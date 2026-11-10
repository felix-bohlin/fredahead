import { eq } from "drizzle-orm"
import { newId } from "../../src/lib/domain/ids.ts"
import { randomToken } from "../../src/lib/domain/tokens.ts"
import type { Db } from "../../src/lib/server/db/client.ts"
import {
  comments,
  posts,
  reactions,
  subjects,
  userStats,
  users,
} from "../../src/lib/server/db/schema.ts"

let clock = Date.UTC(2026, 10, 22)
/** Strictly increasing ids, so tests never collide. */
export const nextId = () => newId((clock += 1), () => 0)

export async function makeUser(
  db: Db,
  overrides: Partial<typeof users.$inferInsert> = {},
) {
  const id = nextId()
  await db.insert(users).values({
    id,
    username: `user${id}`.slice(0, 20),
    displayName: `User ${id}`,
    webauthnHandle: randomToken(),
    createdAt: clock,
    ...overrides,
  })
  return id
}

export async function makePost(
  db: Db,
  authorId: number,
  extra: { wallOwnerId?: number; kind?: "text" | "poll" } = {},
) {
  const id = nextId()
  await db.batch([
    db.insert(subjects).values({
      id,
      kind: "post",
      // The author owns the post (reactions and comments credit them).
      ownerId: authorId,
      createdAt: clock,
    }),
    db.insert(posts).values({
      id,
      authorId,
      wallOwnerId: extra.wallOwnerId ?? null,
      kind: extra.kind ?? "text",
      body: "hej",
      createdAt: clock,
    }),
  ])
  return id
}

export async function makeComment(db: Db, parentId: number, authorId: number) {
  const id = nextId()
  await db.batch([
    db
      .insert(subjects)
      .values({ id, kind: "comment", ownerId: authorId, createdAt: clock }),
    db
      .insert(comments)
      .values({ id, parentId, authorId, body: "kul!", createdAt: clock }),
  ])
  return id
}

export async function react(
  db: Db,
  subjectId: number,
  userId: number,
  emoji = "like",
) {
  await db
    .insert(reactions)
    .values({ subjectId, userId, emoji, createdAt: clock })
}

export async function stats(db: Db, userId: number) {
  const [row] = await db
    .select()
    .from(userStats)
    .where(eq(userStats.userId, userId))
  return row
}

export async function subject(db: Db, id: number) {
  const [row] = await db.select().from(subjects).where(eq(subjects.id, id))
  return row
}
