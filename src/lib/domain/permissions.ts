/**
 * Who may do what. One place, pure, exhaustively tested, so routes and
 * services ask `can(...)` instead of re-deriving the rules.
 *
 * Rules (from the plan):
 * - Only active members act. Placeholders (the birthday person before the
 *   reveal) and deleted accounts can't.
 * - You edit only what you wrote. You delete what you wrote.
 * - Wall owners can also delete posts on their wall, and album owners can
 *   delete photos in their album.
 * - Admins can delete anything, but not edit other people's words.
 */

export type Role = "member" | "admin"
export type UserStatus = "placeholder" | "active" | "deleted"

export interface Viewer {
  id: number
  role: Role
  status: UserStatus
}

export type Resource =
  | { kind: "post"; authorId: number; wallOwnerId: number | null }
  | { kind: "comment"; authorId: number }
  | { kind: "photo"; uploaderId: number; albumOwnerId?: number | null }
  | { kind: "album"; ownerId: number | null }
  | { kind: "message"; senderId: number }
  | { kind: "shout"; authorId: number }

export type Action = "edit" | "delete"

function authorOf(resource: Resource): number | null {
  switch (resource.kind) {
    case "post":
    case "comment":
    case "shout":
      return resource.authorId
    case "photo":
      return resource.uploaderId
    case "album":
      return resource.ownerId
    case "message":
      return resource.senderId
  }
}

export function isActive(viewer: Viewer | null): viewer is Viewer {
  return viewer?.status === "active"
}

export function can(
  viewer: Viewer | null,
  action: Action,
  resource: Resource,
): boolean {
  if (!isActive(viewer)) return false
  const own = authorOf(resource) === viewer.id

  if (action === "edit") {
    // Shared albums (no owner) can be renamed by admins only.
    if (resource.kind === "album" && resource.ownerId === null) {
      return viewer.role === "admin"
    }
    return own
  }

  // delete
  if (own || viewer.role === "admin") return true
  if (resource.kind === "post" && resource.wallOwnerId === viewer.id)
    return true
  if (resource.kind === "photo" && resource.albumOwnerId === viewer.id)
    return true
  return false
}

/**
 * Adding photos to an album: your own albums, and shared albums (anyone).
 */
export function canAddToAlbum(
  viewer: Viewer | null,
  album: { ownerId: number | null },
): boolean {
  return (
    isActive(viewer) && (album.ownerId === null || album.ownerId === viewer.id)
  )
}

/** Shared albums ("Födelsedag 2026") are created by admins. */
export function canCreateSharedAlbum(viewer: Viewer | null): boolean {
  return canAdminister(viewer)
}

/** Writing on a wall: any active member, on anyone who isn't deleted. */
export function canPostOnWall(
  viewer: Viewer | null,
  wallOwner: { status: UserStatus },
): boolean {
  return isActive(viewer) && wallOwner.status !== "deleted"
}

export function canAdminister(viewer: Viewer | null): boolean {
  return isActive(viewer) && viewer.role === "admin"
}

/** Anyone active can invite (user's decision: anyone, anytime). */
export function canInvite(viewer: Viewer | null): boolean {
  return isActive(viewer)
}
