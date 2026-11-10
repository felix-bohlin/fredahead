import { describe, expect, it } from "vite-plus/test"
import {
  can,
  canAddToAlbum,
  canAdminister,
  canCreateSharedAlbum,
  canInvite,
  canPostOnWall,
  type Resource,
  type Viewer,
} from "./permissions.ts"

const anna: Viewer = { id: 1, role: "member", status: "active" }
const erik: Viewer = { id: 2, role: "member", status: "active" }
const admin: Viewer = { id: 9, role: "admin", status: "active" }
const placeholder: Viewer = { id: 3, role: "member", status: "placeholder" }
const deleted: Viewer = { id: 4, role: "admin", status: "deleted" }

const timelinePost: Resource = { kind: "post", authorId: 1, wallOwnerId: null }
const wallPostOnErik: Resource = { kind: "post", authorId: 1, wallOwnerId: 2 }

describe("can", () => {
  it("lets authors edit and delete their own things", () => {
    for (const r of [
      timelinePost,
      wallPostOnErik,
      { kind: "comment", authorId: 1 },
      { kind: "photo", uploaderId: 1 },
      { kind: "album", ownerId: 1 },
      { kind: "message", senderId: 1 },
      { kind: "shout", authorId: 1 },
    ] satisfies Resource[]) {
      expect(can(anna, "edit", r), r.kind).toBe(true)
      expect(can(anna, "delete", r), r.kind).toBe(true)
      expect(can(erik, "edit", r), r.kind).toBe(false)
    }
  })

  it("lets wall owners delete, but not edit, posts on their wall", () => {
    expect(can(erik, "delete", wallPostOnErik)).toBe(true)
    expect(can(erik, "edit", wallPostOnErik)).toBe(false)
    expect(can(erik, "delete", timelinePost)).toBe(false)
  })

  it("lets admins delete anything but edit only their own", () => {
    expect(can(admin, "delete", timelinePost)).toBe(true)
    expect(can(admin, "delete", { kind: "message", senderId: 1 })).toBe(true)
    expect(can(admin, "edit", timelinePost)).toBe(false)
  })

  it("lets only admins rename shared albums", () => {
    const shared: Resource = { kind: "album", ownerId: null }
    expect(can(admin, "edit", shared)).toBe(true)
    expect(can(anna, "edit", shared)).toBe(false)
    expect(can(anna, "delete", shared)).toBe(false)
  })

  it("lets album owners delete photos others added to their album", () => {
    const inAnnasAlbum: Resource = {
      kind: "photo",
      uploaderId: erik.id,
      albumOwnerId: anna.id,
    }
    expect(can(anna, "delete", inAnnasAlbum)).toBe(true)
    expect(can(erik, "delete", inAnnasAlbum)).toBe(true)
    expect(can(anna, "edit", inAnnasAlbum)).toBe(false)
    const inShared: Resource = {
      kind: "photo",
      uploaderId: erik.id,
      albumOwnerId: null,
    }
    expect(can(anna, "delete", inShared)).toBe(false)
    expect(can(admin, "delete", inShared)).toBe(true)
  })

  it("never lets placeholders, deleted accounts or nobody act", () => {
    const ownByPlaceholder: Resource = { kind: "comment", authorId: 3 }
    expect(can(placeholder, "edit", ownByPlaceholder)).toBe(false)
    expect(can(deleted, "delete", timelinePost)).toBe(false)
    expect(can(null, "delete", timelinePost)).toBe(false)
  })
})

describe("capabilities", () => {
  it("wall posts go to anyone not deleted, including the BP placeholder", () => {
    expect(canPostOnWall(anna, { status: "placeholder" })).toBe(true)
    expect(canPostOnWall(anna, { status: "active" })).toBe(true)
    expect(canPostOnWall(anna, { status: "deleted" })).toBe(false)
    expect(canPostOnWall(placeholder, { status: "active" })).toBe(false)
  })

  it("admin pages need an active admin", () => {
    expect(canAdminister(admin)).toBe(true)
    expect(canAdminister(anna)).toBe(false)
    expect(canAdminister(deleted)).toBe(false)
  })

  it("photos go into your own albums and shared ones; admins make shared ones", () => {
    expect(canAddToAlbum(anna, { ownerId: anna.id })).toBe(true)
    expect(canAddToAlbum(anna, { ownerId: null })).toBe(true)
    expect(canAddToAlbum(anna, { ownerId: erik.id })).toBe(false)
    expect(canAddToAlbum(placeholder, { ownerId: null })).toBe(false)
    expect(canCreateSharedAlbum(admin)).toBe(true)
    expect(canCreateSharedAlbum(anna)).toBe(false)
  })

  it("any active member can invite", () => {
    expect(canInvite(anna)).toBe(true)
    expect(canInvite(placeholder)).toBe(false)
    expect(canInvite(null)).toBe(false)
  })
})
