/**
 * Your own account: a copy of everything you made (data export), and
 * deleting the account. Deleting always removes what identifies you and
 * every way to log in; your posts, comments and photos stay (signed
 * "Före detta medlem") unless you ask to erase them too.
 */
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm"
import { mediaUrl } from "#lib/domain/images.ts"
import { isActive, type Viewer } from "#lib/domain/permissions.ts"
import type { Db } from "../db/client.ts"
import {
  adminLoginLinks,
  albums,
  bfRequests,
  comments,
  credentials,
  deviceLinks,
  friendRequests,
  friendships,
  groupChats,
  groupMembers,
  groupMessages,
  invites,
  notifications,
  photos,
  pmConversations,
  pmMessages,
  pollVotes,
  posts,
  profileVisits,
  pushSubscriptions,
  reactions,
  sessions,
  shouts,
  subjects,
  users,
} from "../db/schema.ts"

/** Usernames of deleted accounts: freed from the person, still unique. */
export function goneUsername(id: number) {
  return `gone_${id.toString(36)}`.slice(0, 20)
}

export type DeleteProblem = "not_allowed" | "last_admin"

export async function deleteAccount(
  db: Db,
  viewer: Viewer,
  input: { eraseContent: boolean },
): Promise<{ ok: true } | { ok: false; problem: DeleteProblem }> {
  if (!isActive(viewer)) return { ok: false, problem: "not_allowed" }
  const me = viewer.id
  // Someone has to be able to run the site.
  if (viewer.role === "admin") {
    const [others] = await db
      .select({ n: sql<number>`count(*)` })
      .from(users)
      .where(
        and(
          eq(users.role, "admin"),
          eq(users.status, "active"),
          sql`${users.id} <> ${me}`,
        ),
      )
    if (!others?.n) return { ok: false, problem: "last_admin" }
  }

  // Groups where I'm the last member go away (their subjects first: see
  // the note in groups.ts about D1's trigger depth).
  const lonely = await db.all<{ id: number }>(sql`SELECT group_id AS id
      FROM group_members
      WHERE group_id IN (SELECT group_id FROM group_members WHERE user_id = ${me})
      GROUP BY group_id HAVING count(*) = 1`)
  const lonelyIds = lonely.map((row) => row.id)

  const erase = input.eraseContent
    ? [
        // Everything with a subject: posts (and their comments), comments,
        // photos, private and group messages. Triggers fix counts and queue
        // the photos' files for deletion.
        db.delete(subjects).where(eq(subjects.ownerId, me)),
        db.delete(shouts).where(eq(shouts.authorId, me)),
        db
          .delete(albums)
          .where(and(eq(albums.ownerId, me), eq(albums.kind, "personal"))),
        db.delete(reactions).where(eq(reactions.userId, me)),
        db.delete(pollVotes).where(eq(pollVotes.userId, me)),
      ]
    : []

  await db.batch([
    // Every way in (first, so the batch's type has a fixed first item).
    db.delete(credentials).where(eq(credentials.userId, me)),
    ...(lonelyIds.length
      ? [
          db
            .delete(subjects)
            .where(
              inArray(
                subjects.id,
                db
                  .select({ id: groupMessages.id })
                  .from(groupMessages)
                  .where(inArray(groupMessages.groupId, lonelyIds)),
              ),
            ),
          db.delete(groupChats).where(inArray(groupChats.id, lonelyIds)),
        ]
      : []),
    ...erase,
    db.delete(sessions).where(eq(sessions.userId, me)),
    db.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, me)),
    db.delete(adminLoginLinks).where(eq(adminLoginLinks.userId, me)),
    db.delete(deviceLinks).where(eq(deviceLinks.approvedBy, me)),
    // Ties to other people.
    db
      .delete(friendships)
      .where(or(eq(friendships.userLow, me), eq(friendships.userHigh, me))),
    db
      .delete(friendRequests)
      .where(or(eq(friendRequests.fromId, me), eq(friendRequests.toId, me))),
    db
      .delete(bfRequests)
      .where(or(eq(bfRequests.fromId, me), eq(bfRequests.toId, me))),
    db
      .update(users)
      .set({ bestFriendId: null })
      .where(eq(users.bestFriendId, me)),
    db.delete(groupMembers).where(eq(groupMembers.userId, me)),
    db
      .delete(profileVisits)
      .where(
        or(eq(profileVisits.visitorId, me), eq(profileVisits.profileId, me)),
      ),
    db
      .delete(invites)
      .where(and(eq(invites.inviterId, me), isNull(invites.usedBy))),
    db.delete(notifications).where(eq(notifications.recipientId, me)),
    // What identifies me. The row stays so content can say "Före detta
    // medlem"; the avatar trigger queues the picture for deletion.
    db
      .update(users)
      .set({
        status: "deleted",
        username: goneUsername(me),
        displayName: "Före detta medlem",
        presentation: null,
        statusText: null,
        statusAt: null,
        birthdayDay: null,
        birthdayMonth: null,
        avatarKey: null,
        profileTheme: null,
        bestFriendId: null,
        claimTokenHash: null,
        role: "member",
      })
      .where(eq(users.id, me)),
  ])
  return { ok: true }
}

/**
 * Everything you made, as plain data: your profile, posts (on the feed and
 * on walls), comments, photos and albums, private conversations (both
 * sides: they're yours too), what you wrote in groups, shouts, reactions
 * and friends. Photo URLs work while you're logged in.
 */
export async function exportAccount(db: Db, userId: number, origin: string) {
  const [me] = await db.select().from(users).where(eq(users.id, userId))
  if (!me) return null
  const wallOwner = sql<
    string | null
  >`(SELECT display_name FROM users w WHERE w.id = ${posts.wallOwnerId})`
  const other = sql<string>`(SELECT display_name FROM users o WHERE o.id = CASE WHEN ${pmConversations.userLow} = ${userId} THEN ${pmConversations.userHigh} ELSE ${pmConversations.userLow} END)`
  const [
    myPosts,
    myComments,
    myPhotos,
    myAlbums,
    privateMessages,
    groupTexts,
    myShouts,
    myReactions,
    myFriends,
  ] = await Promise.all([
    db
      .select({
        id: posts.id,
        kind: posts.kind,
        body: posts.body,
        onWallOf: wallOwner,
        createdAt: posts.createdAt,
        editedAt: posts.editedAt,
      })
      .from(posts)
      .where(eq(posts.authorId, userId))
      .orderBy(posts.id),
    db
      .select({
        id: comments.id,
        on: comments.parentId,
        body: comments.body,
        createdAt: comments.createdAt,
      })
      .from(comments)
      .where(eq(comments.authorId, userId))
      .orderBy(comments.id),
    db
      .select({
        id: photos.id,
        albumId: photos.albumId,
        key: photos.key,
        caption: photos.caption,
        width: photos.width,
        height: photos.height,
        createdAt: photos.createdAt,
      })
      .from(photos)
      .where(and(eq(photos.uploaderId, userId), eq(photos.state, "ready")))
      .orderBy(photos.id),
    db
      .select({
        id: albums.id,
        title: albums.title,
        createdAt: albums.createdAt,
      })
      .from(albums)
      .where(eq(albums.ownerId, userId)),
    db
      .select({
        with: other,
        fromMe: sql<number>`${pmMessages.senderId} = ${userId}`,
        body: pmMessages.body,
        createdAt: pmMessages.createdAt,
      })
      .from(pmMessages)
      .innerJoin(
        pmConversations,
        eq(pmConversations.id, pmMessages.conversationId),
      )
      .where(
        or(
          eq(pmConversations.userLow, userId),
          eq(pmConversations.userHigh, userId),
        ),
      )
      .orderBy(pmMessages.id),
    db
      .select({
        group: groupChats.name,
        body: groupMessages.body,
        createdAt: groupMessages.createdAt,
      })
      .from(groupMessages)
      .innerJoin(groupChats, eq(groupChats.id, groupMessages.groupId))
      .where(
        and(eq(groupMessages.senderId, userId), eq(groupMessages.kind, "text")),
      )
      .orderBy(groupMessages.id),
    db
      .select({ body: shouts.body, createdAt: shouts.createdAt })
      .from(shouts)
      .where(eq(shouts.authorId, userId))
      .orderBy(desc(shouts.id)),
    db
      .select({
        on: reactions.subjectId,
        emoji: reactions.emoji,
        createdAt: reactions.createdAt,
      })
      .from(reactions)
      .where(eq(reactions.userId, userId)),
    db
      .select({
        name: users.displayName,
        username: users.username,
      })
      .from(friendships)
      .innerJoin(
        users,
        sql`${users.id} = CASE WHEN ${friendships.userLow} = ${userId} THEN ${friendships.userHigh} ELSE ${friendships.userLow} END`,
      )
      .where(
        or(eq(friendships.userLow, userId), eq(friendships.userHigh, userId)),
      ),
  ])
  const iso = (ms: number | null) => (ms ? new Date(ms).toISOString() : null)
  return {
    format: "fredahead-export/1",
    exportedAt: new Date().toISOString(),
    profile: {
      username: me.username,
      displayName: me.displayName,
      presentation: me.presentation,
      status: me.statusText,
      birthday:
        me.birthdayDay && me.birthdayMonth
          ? { day: me.birthdayDay, month: me.birthdayMonth }
          : null,
      language: me.locale,
      memberSince: iso(me.createdAt),
      avatar: me.avatarKey
        ? `${origin}${mediaUrl("avatar", me.avatarKey, "f")}`
        : null,
    },
    posts: myPosts.map((post) => ({
      ...post,
      createdAt: iso(post.createdAt),
      editedAt: iso(post.editedAt),
    })),
    comments: myComments.map((comment) => ({
      ...comment,
      createdAt: iso(comment.createdAt),
    })),
    albums: myAlbums.map((album) => ({
      ...album,
      createdAt: iso(album.createdAt),
    })),
    photos: myPhotos.map(({ key, ...photo }) => ({
      ...photo,
      createdAt: iso(photo.createdAt),
      url: `${origin}${mediaUrl("photo", key, "f")}`,
    })),
    privateMessages: privateMessages.map((message) => ({
      ...message,
      fromMe: Boolean(message.fromMe),
      createdAt: iso(message.createdAt),
    })),
    groupMessages: groupTexts.map((message) => ({
      ...message,
      createdAt: iso(message.createdAt),
    })),
    shouts: myShouts.map((shout) => ({
      ...shout,
      createdAt: iso(shout.createdAt),
    })),
    reactions: myReactions.map((reaction) => ({
      ...reaction,
      createdAt: iso(reaction.createdAt),
    })),
    friends: myFriends,
  }
}

export type AccountExport = NonNullable<
  Awaited<ReturnType<typeof exportAccount>>
>
