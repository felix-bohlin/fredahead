/**
 * Group chats (rules in domain/groups.ts). Like private messages, but with a
 * membership row per person holding their read pointer. The lines between
 * messages ("Anna lade till Erik") are rows too, so the history tells what
 * happened; they're subjects only to share the id space.
 */
import { and, desc, eq, inArray, lt, notInArray, sql } from "drizzle-orm"
import {
  checkGroupName,
  checkNewGroup,
  type GroupProblem,
  isGroupUnread,
  roomLeft,
} from "#lib/domain/groups.ts"
import { newId } from "#lib/domain/ids.ts"
import { checkMessage, isTyping, THREAD_PAGE } from "#lib/domain/messages.ts"
import { isActive, type Viewer } from "#lib/domain/permissions.ts"
import type { Db } from "../db/client.ts"
import {
  groupChats,
  groupMembers,
  groupMessages,
  notifications,
  subjects,
  users,
} from "../db/schema.ts"
import { wantPush } from "../push/queue.ts"
import { mentionNotifications, mentionRecipients } from "./mentions.ts"

type LineKind = "created" | "added" | "left" | "renamed"

/** Ids that are active members of the site (not placeholders or gone). */
async function activeIds(db: Db, ids: number[]) {
  if (!ids.length) return []
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(and(inArray(users.id, ids), eq(users.status, "active")))
  return rows.map((row) => row.id)
}

async function membership(db: Db, groupId: number, userId: number) {
  const [row] = await db
    .select({ lastReadId: groupMembers.lastReadId })
    .from(groupMembers)
    .where(
      and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)),
    )
  return row ?? null
}

async function memberCount(db: Db, groupId: number) {
  const [row] = await db
    .select({ n: sql<number>`count(*)` })
    .from(groupMembers)
    .where(eq(groupMembers.groupId, groupId))
  return row?.n ?? 0
}

/** A line in the history, and the group's "last activity" moving up. */
function line(
  db: Db,
  input: {
    groupId: number
    actorId: number
    kind: LineKind
    data?: Record<string, unknown>
    now: number
  },
) {
  const id = newId(input.now)
  return {
    id,
    statements: [
      db.insert(subjects).values({
        id,
        kind: "group_message",
        ownerId: input.actorId,
        createdAt: input.now,
      }),
      db.insert(groupMessages).values({
        id,
        groupId: input.groupId,
        senderId: input.actorId,
        kind: input.kind,
        body: "",
        data: input.data ?? null,
        createdAt: input.now,
      }),
      db
        .update(groupChats)
        .set({ updatedAt: input.now })
        .where(eq(groupChats.id, input.groupId)),
    ] as const,
  }
}

/** "Anna lade till dig i Tjejmiddag", one per person and group. */
function addedNotifications(
  db: Db,
  input: {
    groupId: number
    name: string
    actorId: number
    lineId: number
    userIds: number[]
    now: number
  },
) {
  wantPush(input.userIds)
  return input.userIds.map((recipientId) =>
    db
      .insert(notifications)
      .values({
        id: newId(input.now),
        recipientId,
        kind: "group_added",
        groupKey: `group_added:${input.groupId}`,
        actorId: input.actorId,
        subjectId: input.lineId,
        data: { name: input.name },
        createdAt: input.now,
        updatedAt: input.now,
      })
      .onConflictDoUpdate({
        target: [notifications.recipientId, notifications.groupKey],
        set: {
          actorId: input.actorId,
          subjectId: input.lineId,
          data: { name: input.name },
          readAt: null,
          updatedAt: input.now,
        },
      }),
  )
}

export async function createGroup(
  db: Db,
  input: { creator: Viewer; name: string; memberIds: number[]; now: number },
): Promise<
  | { ok: true; id: number }
  | { ok: false; problem: GroupProblem | "not_allowed" }
> {
  const { creator, now } = input
  if (!isActive(creator)) return { ok: false, problem: "not_allowed" }
  const others = await activeIds(
    db,
    input.memberIds.filter((id) => id !== creator.id),
  )
  const checked = checkNewGroup({ name: input.name, memberIds: others })
  if (!checked.ok) return checked
  const id = newId(now)
  const created = line(db, {
    groupId: id,
    actorId: creator.id,
    kind: "created",
    data: { userIds: others },
    now: now + 1,
  })
  await db.batch([
    db.insert(groupChats).values({
      id,
      name: checked.name,
      createdBy: creator.id,
      createdAt: now,
      updatedAt: now,
    }),
    db.insert(groupMembers).values(
      [creator.id, ...others].map((userId) => ({
        groupId: id,
        userId,
        joinedAt: now,
        // The creator has seen the "created" line.
        lastReadId: userId === creator.id ? created.id : 0,
      })),
    ),
    ...created.statements,
    ...addedNotifications(db, {
      groupId: id,
      name: checked.name,
      actorId: creator.id,
      lineId: created.id,
      userIds: others,
      now,
    }),
  ])
  return { ok: true, id }
}

export async function addMembers(
  db: Db,
  input: { viewer: Viewer; groupId: number; userIds: number[]; now: number },
): Promise<
  | { ok: true; added: number }
  | { ok: false; problem: "not_found" | "not_allowed" | "too_many" | "none" }
> {
  const { viewer, groupId, now } = input
  if (!isActive(viewer)) return { ok: false, problem: "not_allowed" }
  const [group] = await db
    .select({ name: groupChats.name })
    .from(groupChats)
    .where(eq(groupChats.id, groupId))
  if (!group || !(await membership(db, groupId, viewer.id)))
    return { ok: false, problem: "not_found" }
  const current = await db
    .select({ userId: groupMembers.userId })
    .from(groupMembers)
    .where(eq(groupMembers.groupId, groupId))
  const already = new Set(current.map((row) => row.userId))
  const fresh = await activeIds(
    db,
    input.userIds.filter((id) => !already.has(id)),
  )
  if (!fresh.length) return { ok: false, problem: "none" }
  if (fresh.length > roomLeft(current.length))
    return { ok: false, problem: "too_many" }
  const added = line(db, {
    groupId,
    actorId: viewer.id,
    kind: "added",
    data: { userIds: fresh },
    now,
  })
  await db.batch([
    db
      .insert(groupMembers)
      .values(fresh.map((userId) => ({ groupId, userId, joinedAt: now })))
      .onConflictDoNothing(),
    ...added.statements,
    ...addedNotifications(db, {
      groupId,
      name: group.name,
      actorId: viewer.id,
      lineId: added.id,
      userIds: fresh,
      now,
    }),
  ])
  return { ok: true, added: fresh.length }
}

export async function renameGroup(
  db: Db,
  input: { viewer: Viewer; groupId: number; name: string; now: number },
): Promise<
  | { ok: true }
  | { ok: false; problem: "bad_name" | "not_found" | "not_allowed" }
> {
  const { viewer, groupId, now } = input
  if (!isActive(viewer)) return { ok: false, problem: "not_allowed" }
  const checked = checkGroupName(input.name)
  if (!checked.ok) return checked
  if (!(await membership(db, groupId, viewer.id)))
    return { ok: false, problem: "not_found" }
  const renamed = line(db, {
    groupId,
    actorId: viewer.id,
    kind: "renamed",
    data: { name: checked.name },
    now,
  })
  await db.batch([
    db
      .update(groupChats)
      .set({ name: checked.name })
      .where(eq(groupChats.id, groupId)),
    ...renamed.statements,
  ])
  return { ok: true }
}

/** Leaves the group; the last one out takes the group (and its history) along. */
export async function leaveGroup(
  db: Db,
  input: { viewer: Viewer; groupId: number; now: number },
): Promise<"left" | "deleted" | "not_found"> {
  const { viewer, groupId, now } = input
  if (!(await membership(db, groupId, viewer.id))) return "not_found"
  if ((await memberCount(db, groupId)) <= 1) {
    // Subjects first (their messages, reactions and notifications cascade),
    // then the group. Deleting only the group would leave subjects behind.
    await db.batch([
      db
        .delete(subjects)
        .where(
          inArray(
            subjects.id,
            db
              .select({ id: groupMessages.id })
              .from(groupMessages)
              .where(eq(groupMessages.groupId, groupId)),
          ),
        ),
      db.delete(groupChats).where(eq(groupChats.id, groupId)),
    ])
    return "deleted"
  }
  const left = line(db, { groupId, actorId: viewer.id, kind: "left", now })
  await db.batch([
    db
      .delete(groupMembers)
      .where(
        and(
          eq(groupMembers.groupId, groupId),
          eq(groupMembers.userId, viewer.id),
        ),
      ),
    ...left.statements,
  ])
  return "left"
}

export async function sendGroupMessage(
  db: Db,
  input: { sender: Viewer; groupId: number; body: string; now: number },
): Promise<
  | { ok: true; id: number }
  | { ok: false; problem: "empty" | "too_long" | "not_allowed" | "not_found" }
> {
  const { sender, groupId, now } = input
  if (!isActive(sender)) return { ok: false, problem: "not_allowed" }
  const checked = checkMessage(input.body)
  if (!checked.ok) return checked
  if (!(await membership(db, groupId, sender.id)))
    return { ok: false, problem: "not_found" }
  // @mentions notify members of this group only (it's their conversation).
  const members = await db
    .select({ userId: groupMembers.userId })
    .from(groupMembers)
    .where(eq(groupMembers.groupId, groupId))
  const inGroup = new Set(members.map((row) => row.userId))
  const mentioned = (
    await mentionRecipients(db, checked.body, sender.id)
  ).filter((id) => inGroup.has(id))
  const id = newId(now)
  await db.batch([
    db.insert(subjects).values({
      id,
      kind: "group_message",
      ownerId: sender.id,
      createdAt: now,
    }),
    db.insert(groupMessages).values({
      id,
      groupId,
      senderId: sender.id,
      body: checked.body,
      createdAt: now,
    }),
    db
      .update(groupChats)
      .set({ lastMessageId: id, lastSenderId: sender.id, updatedAt: now })
      .where(eq(groupChats.id, groupId)),
    // The sender has read their own message, and stopped typing.
    db
      .update(groupMembers)
      .set({ lastReadId: id, typingUntil: 0 })
      .where(
        and(
          eq(groupMembers.groupId, groupId),
          eq(groupMembers.userId, sender.id),
        ),
      ),
    ...mentionNotifications(db, mentioned, {
      actorId: sender.id,
      subjectId: id,
      now,
    }),
  ])
  wantPush([...inGroup].filter((userId) => userId !== sender.id))
  return { ok: true, id }
}

/** A group as one of its members sees it: members and the latest page. */
export async function groupThread(
  db: Db,
  input: { viewerId: number; groupId: number; before?: number },
) {
  const [group] = await db
    .select({
      id: groupChats.id,
      name: groupChats.name,
      lastMessageId: groupChats.lastMessageId,
      lastSenderId: groupChats.lastSenderId,
    })
    .from(groupChats)
    .where(eq(groupChats.id, input.groupId))
  if (!group) return null
  const members = await db
    .select({
      userId: groupMembers.userId,
      lastReadId: groupMembers.lastReadId,
      typingUntil: groupMembers.typingUntil,
      username: users.username,
      displayName: users.displayName,
      status: users.status,
      avatarKey: users.avatarKey,
    })
    .from(groupMembers)
    .innerJoin(users, eq(users.id, groupMembers.userId))
    .where(eq(groupMembers.groupId, input.groupId))
    .orderBy(users.displayName)
  if (!members.some((member) => member.userId === input.viewerId)) return null
  const rows = await db
    .select({
      id: groupMessages.id,
      kind: groupMessages.kind,
      senderId: groupMessages.senderId,
      body: groupMessages.body,
      data: groupMessages.data,
      createdAt: groupMessages.createdAt,
      reactionCounts: subjects.reactionCounts,
      senderName: users.displayName,
      senderUsername: users.username,
      senderStatus: users.status,
      senderAvatar: users.avatarKey,
    })
    .from(groupMessages)
    .innerJoin(subjects, eq(subjects.id, groupMessages.id))
    .innerJoin(users, eq(users.id, groupMessages.senderId))
    .where(
      and(
        eq(groupMessages.groupId, input.groupId),
        input.before ? lt(groupMessages.id, input.before) : undefined,
      ),
    )
    .orderBy(desc(groupMessages.id))
    .limit(THREAD_PAGE + 1)
  // Names for "Anna lade till Erik och Cia" lines.
  const mentionedIds = new Set<number>()
  for (const row of rows)
    for (const id of userIdsOf(row.data)) mentionedIds.add(id)
  const named = mentionedIds.size
    ? await db
        .select({
          id: users.id,
          displayName: users.displayName,
          status: users.status,
        })
        .from(users)
        .where(inArray(users.id, [...mentionedIds]))
    : []
  return {
    group,
    members,
    names: Object.fromEntries(named.map((user) => [user.id, user])),
    messages: rows.slice(0, THREAD_PAGE).reverse(),
    more: rows.length > THREAD_PAGE,
  }
}

export function userIdsOf(data: unknown): number[] {
  const ids = (data as { userIds?: unknown } | null)?.userIds
  return Array.isArray(ids)
    ? ids.filter((id): id is number => Number.isSafeInteger(id))
    : []
}

/** Moves the viewer's read pointer up to `upTo` (never back, never past the end). */
export async function markGroupRead(
  db: Db,
  viewerId: number,
  groupId: number,
  upTo: number,
) {
  await db.run(
    sql`UPDATE group_members SET last_read_id = MAX(last_read_id, ${upTo})
        WHERE group_id = ${groupId} AND user_id = ${viewerId}
          AND ${upTo} <= (SELECT COALESCE(max(id), 0) FROM group_messages WHERE group_id = ${groupId})`,
  )
}

/**
 * The viewer's groups for the inbox, with the last message, unread state
 * (and how many unread texts), and whether anyone else is typing.
 */
export async function groupsOf(db: Db, userId: number, now = Date.now()) {
  const rows = await db
    .select({
      id: groupChats.id,
      name: groupChats.name,
      lastMessageId: groupChats.lastMessageId,
      lastSenderId: groupChats.lastSenderId,
      updatedAt: groupChats.updatedAt,
      lastReadId: groupMembers.lastReadId,
      lastBody: groupMessages.body,
      lastSenderName: users.displayName,
      members: sql<number>`(SELECT count(*) FROM group_members m WHERE m.group_id = ${groupChats.id})`,
      unreadCount: sql<number>`(SELECT count(*) FROM group_messages u
        WHERE u.group_id = ${groupChats.id} AND u.kind = 'text'
          AND u.sender_id <> ${userId} AND u.id > ${groupMembers.lastReadId})`,
      typingUntil: sql<number>`(SELECT COALESCE(max(t.typing_until), 0) FROM group_members t
        WHERE t.group_id = ${groupChats.id} AND t.user_id <> ${userId})`,
      // Two other members' faces for the group's avatar (the first to join).
      faces: sql<string>`(SELECT json_group_array(json_object('displayName', f.display_name, 'avatarKey', f.avatar_key))
        FROM (SELECT u.display_name, u.avatar_key FROM group_members fm JOIN users u ON u.id = fm.user_id
          WHERE fm.group_id = ${groupChats.id} AND fm.user_id <> ${userId} AND u.status <> 'deleted'
          ORDER BY fm.joined_at, fm.user_id LIMIT 2) f)`,
    })
    .from(groupMembers)
    .innerJoin(groupChats, eq(groupChats.id, groupMembers.groupId))
    .leftJoin(groupMessages, eq(groupMessages.id, groupChats.lastMessageId))
    .leftJoin(users, eq(users.id, groupChats.lastSenderId))
    .where(eq(groupMembers.userId, userId))
    .orderBy(desc(groupChats.updatedAt))
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    updatedAt: row.updatedAt,
    members: row.members,
    lastBody: row.lastBody ?? null,
    lastSenderName: row.lastSenderName ?? null,
    lastFromMe: row.lastSenderId === userId,
    unread: isGroupUnread(row, userId, row.lastReadId),
    unreadCount: isGroupUnread(row, userId, row.lastReadId)
      ? row.unreadCount
      : 0,
    typing: isTyping(row.typingUntil, now),
    faces: parseFaces(row.faces),
  }))
}

/** The faces column (a JSON array from SQLite), never failing a page over it. */
function parseFaces(
  json: string | null,
): { displayName: string; avatarKey: string | null }[] {
  try {
    const faces: unknown = JSON.parse(json ?? "[]")
    return Array.isArray(faces)
      ? faces
          .filter((face) => typeof face?.displayName === "string")
          .map((face) => ({
            displayName: face.displayName,
            avatarKey:
              typeof face.avatarKey === "string" ? face.avatarKey : null,
          }))
      : []
  } catch {
    return []
  }
}

/** Says the viewer is typing in a group until `until` (0: stopped). */
export async function setGroupTyping(
  db: Db,
  viewerId: number,
  groupId: number,
  until: number,
) {
  await db
    .update(groupMembers)
    .set({ typingUntil: until })
    .where(
      and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, viewerId)),
    )
}

/** Active members who aren't in the group (for "add people"). */
export async function addableMembers(db: Db, groupId: number) {
  const inGroup = db
    .select({ id: groupMembers.userId })
    .from(groupMembers)
    .where(eq(groupMembers.groupId, groupId))
  return db
    .select({
      id: users.id,
      displayName: users.displayName,
      username: users.username,
      avatarKey: users.avatarKey,
    })
    .from(users)
    .where(and(eq(users.status, "active"), notInArray(users.id, inGroup)))
    .orderBy(users.displayName)
}

/** Senders delete their own texts (admins any); lines stay. */
export async function deleteGroupMessage(
  db: Db,
  viewer: Viewer,
  messageId: number,
) {
  const [message] = await db
    .select({
      senderId: groupMessages.senderId,
      groupId: groupMessages.groupId,
      kind: groupMessages.kind,
    })
    .from(groupMessages)
    .where(eq(groupMessages.id, messageId))
  if (!message || message.kind !== "text") return "not_found" as const
  if (
    !isActive(viewer) ||
    (message.senderId !== viewer.id && viewer.role !== "admin")
  )
    return "not_allowed" as const
  await db.batch([
    db.delete(subjects).where(eq(subjects.id, messageId)),
    // The group's last message moves back, so nobody has a phantom unread.
    db
      .update(groupChats)
      .set({
        lastMessageId: sql`(SELECT max(id) FROM group_messages WHERE group_id = ${message.groupId} AND kind = 'text')`,
        lastSenderId: sql`(SELECT sender_id FROM group_messages WHERE group_id = ${message.groupId} AND kind = 'text' ORDER BY id DESC LIMIT 1)`,
      })
      .where(eq(groupChats.id, message.groupId)),
  ])
  return { groupId: message.groupId }
}

/** Is this user in the group a message belongs to? (Reactions, who reacted.) */
export async function inGroupOf(db: Db, messageId: number, userId: number) {
  const row = await db.get<{ groupId: number | null }>(sql`SELECT
      (SELECT gm.group_id FROM group_messages m
         JOIN group_members gm ON gm.group_id = m.group_id AND gm.user_id = ${userId}
        WHERE m.id = ${messageId}) AS groupId`)
  return row?.groupId ?? null
}
