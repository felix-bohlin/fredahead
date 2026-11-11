import { parseMood } from "#lib/domain/moods.ts"
import { error, fail, redirect } from "@sveltejs/kit"
import { can, canPostOnWall, isActive } from "#lib/domain/permissions.ts"
import { db } from "#lib/server/db/index.ts"
import {
  deletePost,
  profileByUsername,
  wallPosts,
  writeOnWall,
} from "#lib/server/services/profiles.ts"
import { interactionsFor } from "#lib/server/services/comments.ts"
import {
  friendAction,
  friendsOf,
  relation,
  setStatus,
} from "#lib/server/services/friends.ts"
import type { FriendAction } from "#lib/domain/friends.ts"
import {
  bfAccept,
  bfDrop,
  bfEnd,
  bfRequest,
  bfStatus,
} from "#lib/server/services/best-friends.ts"
import { isBirthday } from "#lib/domain/birthdays.ts"
import { storedTheme } from "#lib/domain/profile-theme.ts"
import { requestNow } from "#lib/server/clock.ts"
import { pointsOf } from "#lib/server/services/points.ts"
import { recentVisitors, recordVisit } from "#lib/server/services/visits.ts"
import { removeAvatar, saveProfile } from "#lib/server/forms/profile.ts"
import type { Actions, PageServerLoad } from "./$types"

export const load: PageServerLoad = async ({
  params,
  locals,
  url,
  cookies,
}) => {
  const profile = await profileByUsername(db(), params.username)
  if (!profile) error(404)
  const me = locals.user!
  const before = Number(url.searchParams.get("before")) || undefined
  const [wall, friends, rel, bf, visitors, points] = await Promise.all([
    wallPosts(db(), profile.id, before),
    friendsOf(db(), profile.id),
    relation(db(), me.id, profile.id),
    bfStatus(db(), me.id, profile.id),
    recentVisitors(db(), profile.id),
    pointsOf(db(), profile.id),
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
    friends: friends
      .filter((friend) => friend.status !== "deleted")
      .slice(0, 12),
    friendCount: friends.length,
    theme: storedTheme(profile.profileTheme),
    /** A crown for the day (the birthday person wears theirs always). */
    birthdayToday:
      profile.status === "active" &&
      isBirthday(
        { day: profile.birthdayDay, month: profile.birthdayMonth },
        requestNow(cookies),
      ),
    visitors,
    points: {
      points: points.points,
      number: points.number,
      level: points.level,
      next: points.next,
      progress: points.progress,
    },
    relation: rel,
    bf,
    isMe: profile.id === me.id,
    /** ?edit opens the profile editor (the menu's "Redigera profil", no-JS). */
    editing: profile.id === me.id && url.searchParams.has("edit"),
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

const FRIEND_ACTIONS = new Set<FriendAction>([
  "request",
  "accept",
  "decline",
  "cancel",
  "unfriend",
])

export const actions: Actions = {
  // Posted by the page once it's shown (not from load: hovering a link
  // preloads the page, and that isn't a visit).
  visit: async ({ params, locals }) => {
    const profile = await profileByUsername(db(), params.username)
    if (!profile) error(404)
    if (isActive(locals.user) && profile.status !== "deleted")
      await recordVisit(db(), {
        profileId: profile.id,
        visitorId: locals.user.id,
        now: Date.now(),
      })
    return { visited: true }
  },
  friend: async ({ params, locals, request }) => {
    const profile = await profileByUsername(db(), params.username)
    if (!profile) error(404)
    const action = String((await request.formData()).get("do")) as FriendAction
    if (!FRIEND_ACTIONS.has(action)) return fail(400)
    const result = await friendAction(db(), {
      viewer: locals.user!,
      otherId: profile.id,
      action,
      now: Date.now(),
    })
    if (result === "not_found") error(404)
    if (result === "not_allowed") error(403)
    return { friend: action }
  },
  bf: async ({ params, locals, request }) => {
    const profile = await profileByUsername(db(), params.username)
    if (!profile) error(404)
    const action = String((await request.formData()).get("do"))
    const viewer = locals.user!
    const now = Date.now()
    const result =
      action === "request"
        ? await bfRequest(db(), { viewer, otherId: profile.id, now })
        : action === "accept"
          ? await bfAccept(db(), { viewer, fromId: profile.id, now })
          : action === "decline" || action === "cancel"
            ? await bfDrop(db(), { viewer, otherId: profile.id, which: action })
            : action === "end"
              ? await bfEnd(db(), { viewer, otherId: profile.id, now })
              : "bad"
    if (result === "bad") return fail(400)
    if (result === "not_found") error(404)
    if (result === "not_allowed") error(403)
    if (!["requested", "paired", "done"].includes(result))
      return fail(409, { bfProblem: result })
    return { bf: result }
  },
  /** Your own name, presentation and birthday, edited right on your profile. */
  profile: async ({ params, locals, request }) => {
    const me = locals.user!
    if (me.username !== params.username) error(403)
    const form = await request.formData()
    const problem = await saveProfile(me.id, form)
    if (problem)
      return fail(400, {
        profileProblem: problem,
        displayName: String(form.get("displayName") ?? ""),
        presentation: String(form.get("presentation") ?? ""),
      })
    redirect(303, `/u/${me.username}`)
  },
  removeAvatar: async ({ params, locals }) => {
    const me = locals.user!
    if (me.username !== params.username) error(403)
    await removeAvatar(me.id)
    // Back into the editor (where the button was).
    redirect(303, `/u/${me.username}?edit=1`)
  },
  status: async ({ locals, request }) => {
    const form = await request.formData()
    const text = String(form.get("status") ?? "")
    const mood = parseMood(form.get("mood"))
    const result = await setStatus(db(), {
      viewer: locals.user!,
      text,
      mood,
      now: Date.now(),
    })
    if (result === "not_allowed") error(403)
    if (result === "too_long")
      return fail(400, { problem: "status" as const, status: text, mood })
    return { statusSaved: true }
  },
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
