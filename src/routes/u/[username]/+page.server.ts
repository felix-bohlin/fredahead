import { error, fail } from "@sveltejs/kit"
import { can, canPostOnWall } from "#lib/domain/permissions.ts"
import { db } from "#lib/server/db/index.ts"
import {
  deletePost,
  profileByUsername,
  wallPosts,
  writeOnWall,
} from "#lib/server/services/profiles.ts"
import { userAlbums } from "#lib/server/services/photos.ts"
import { interactionsFor } from "#lib/server/services/comments.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({ params, locals, url }) => {
  const profile = await profileByUsername(db(), params.username)
  if (!profile) error(404)
  const me = locals.user!
  const before = Number(url.searchParams.get("before")) || undefined
  const [wall, albums] = await Promise.all([
    wallPosts(db(), profile.id, before),
    userAlbums(db(), profile.id),
  ])
  const extras = await interactionsFor(
    db(),
    me,
    wall.posts.map((post) => ({ id: post.id, ownerId: post.authorId })),
    { latest: 2 },
  )
  return {
    now: Date.now(),
    profile,
    albums,
    isMe: profile.id === me.id,
    canWrite: canPostOnWall(me, profile),
    wall: {
      more: wall.more,
      posts: wall.posts.map((post) => {
        const resource = {
          kind: "post",
          authorId: post.authorId,
          wallOwnerId: profile.id,
        } as const
        return {
          id: post.id,
          body: post.body,
          createdAt: post.createdAt,
          editedAt: post.editedAt,
          author: {
            username: post.authorUsername,
            displayName: post.authorName,
            status: post.authorStatus,
            avatarKey: post.authorAvatar,
          },
          photos: [],
          canEdit: can(me, "edit", resource),
          canDelete: can(me, "delete", resource),
          reactionCounts: post.reactionCounts ?? {},
          commentCount: post.commentCount,
          mine: extras.get(post.id)?.mine ?? [],
          comments: extras.get(post.id)?.comments ?? [],
        }
      }),
    },
  }
}

export const actions: Actions = {
  wallPost: async ({ params, locals, request }) => {
    const profile = await profileByUsername(db(), params.username)
    if (!profile) error(404)
    const body = String((await request.formData()).get("body") ?? "")
    const result = await writeOnWall(db(), {
      author: locals.user!,
      wallOwnerId: profile.id,
      body,
      now: Date.now(),
    })
    if (!result.ok) return fail(400, { problem: result.problem, body })
    return { posted: true }
  },

  deletePost: async ({ locals, request }) => {
    const id = Number((await request.formData()).get("id"))
    const result = await deletePost(db(), locals.user!, id)
    if (result !== "deleted")
      return fail(result === "not_found" ? 404 : 403, { problem: result })
    return { deleted: true }
  },
}
