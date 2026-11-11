/**
 * Image uploads. The browser has already resized and re-encoded the image
 * (which also drops EXIF, GPS included); this checks the result, stores the
 * full image and its thumbnail in R2, then records it. One image per request.
 */
import { json } from "@sveltejs/kit"
import { env } from "cloudflare:workers"
import {
  checkUpload,
  type ImageKind,
  mediaKeys,
  mediaUrl,
  sniffImage,
} from "#lib/domain/images.ts"
import { checkUploadLimits } from "#lib/domain/limits.ts"
import { isSameOriginRequest } from "#lib/domain/origins.ts"
import { randomToken } from "#lib/domain/tokens.ts"
import { forgetCachedUser } from "#lib/server/auth/session.ts"
import { db } from "#lib/server/db/index.ts"
import { jsonError } from "#lib/server/http.ts"
import { canAdminister } from "#lib/domain/permissions.ts"
import { birthdayPerson } from "#lib/server/services/birthday.ts"
import { deleteObjects, drainTrash, putImagePair } from "#lib/server/media.ts"
import {
  addComposerPhoto,
  addPhoto,
  cleanCaption,
  setAvatar,
} from "#lib/server/services/photos.ts"
import { uploadUsage } from "#lib/server/services/uploads.ts"
import type { RequestHandler } from "./$types"

const HEAD_BYTES = 65_536

async function inspect(file: File) {
  const head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer())
  return { info: sniffImage(head), bytes: file.size }
}

export const POST: RequestHandler = async ({ request, url, locals }) => {
  if (!isSameOriginRequest(request, url)) return jsonError(403, "origin")
  const user = locals.user!
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return jsonError(400, "form")
  }
  const kind: ImageKind = form.get("kind") === "avatar" ? "avatar" : "photo"
  const full = form.get("full")
  const thumb = form.get("thumb")
  if (!(full instanceof File) || !(thumb instanceof File))
    return jsonError(400, "files")

  const [fullInfo, thumbInfo] = await Promise.all([
    inspect(full),
    inspect(thumb),
  ])
  const checked = checkUpload(kind, fullInfo, thumbInfo)
  if (!checked.ok) return jsonError(422, checked.problem)

  // Free-plan limits (domain/limits.ts), checked before anything reaches R2.
  const limits = checkUploadLimits({
    kind,
    isAdmin: canAdminister(user),
    bytes: full.size + thumb.size,
    usage: await uploadUsage(db(), user.id),
    now: Date.now(),
  })
  if (!limits.ok)
    return jsonError(
      limits.problem === "daily_limit" ? 429 : 507,
      limits.problem,
    )

  let caption: string | null = null
  let albumId = 0
  // Photos for a post being written: no album, attached when it's saved.
  const forPost = kind === "photo" && form.get("purpose") === "post"
  // Whose avatar: your own, or (admins only) the birthday person's
  // placeholder, which can't log in to choose one.
  let avatarFor = user.id
  if (kind === "avatar" && form.get("forUser")) {
    const bp = await birthdayPerson(db())
    if (
      !canAdminister(user) ||
      !bp ||
      bp.status !== "placeholder" ||
      String(bp.id) !== form.get("forUser")
    )
      return jsonError(403, "not_allowed")
    avatarFor = bp.id
  }
  if (kind === "photo" && !forPost) {
    albumId = Number(form.get("albumId"))
    if (!Number.isSafeInteger(albumId) || albumId <= 0)
      return jsonError(400, "album")
    const cleaned = cleanCaption(String(form.get("caption") ?? ""))
    if (cleaned === false) return jsonError(422, "caption")
    caption = cleaned
  }

  const key = randomToken(16)
  const keys = mediaKeys(kind, key)
  await putImagePair(
    env.MEDIA,
    keys,
    { body: full, type: fullInfo.info!.type },
    { body: thumb, type: thumbInfo.info!.type },
  )

  if (kind === "avatar") {
    await setAvatar(db(), avatarFor, key)
    forgetCachedUser(avatarFor)
    await drainTrash(db(), env.MEDIA)
    return json({ key, url: mediaUrl("avatar", key, "f") })
  }

  if (forPost) {
    const added = await addComposerPhoto(db(), {
      uploader: user,
      key,
      width: checked.full.width,
      height: checked.full.height,
      bytes: full.size + thumb.size,
      now: Date.now(),
    })
    if (!added.ok) {
      await deleteObjects(env.MEDIA, [keys.full, keys.thumb])
      return jsonError(403, added.problem)
    }
    return json({ id: added.id, key, url: mediaUrl("photo", key) })
  }

  const added = await addPhoto(db(), {
    uploader: user,
    albumId,
    key,
    width: checked.full.width,
    height: checked.full.height,
    bytes: full.size + thumb.size,
    caption,
    now: Date.now(),
  })
  if (!added.ok) {
    await deleteObjects(env.MEDIA, [keys.full, keys.thumb])
    return jsonError(added.problem === "gone" ? 404 : 403, added.problem)
  }
  return json({ id: added.id, key, url: mediaUrl("photo", key) })
}
