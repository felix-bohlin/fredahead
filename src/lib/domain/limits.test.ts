import { describe, expect, it } from "vite-plus/test"
import {
  checkUploadLimits,
  DEFAULT_INVITE_LIMIT,
  invitesLeft,
  MEMBER_MAX_BYTES,
  MEMBER_UPLOADS_PER_DAY,
  SITE_MAX_BYTES,
  uploadDay,
  type UploadUsage,
} from "./limits.ts"

const now = Date.UTC(2026, 10, 25, 12)
const usage = (over: Partial<UploadUsage> = {}): UploadUsage => ({
  memberBytes: 0,
  uploadDay: uploadDay(now),
  uploadsToday: 0,
  siteBytes: 0,
  ...over,
})
const check = (
  over: Partial<UploadUsage>,
  extra: { kind?: "photo" | "avatar"; isAdmin?: boolean; bytes?: number } = {},
) =>
  checkUploadLimits({
    kind: extra.kind ?? "photo",
    isAdmin: extra.isAdmin ?? false,
    bytes: extra.bytes ?? 1_000_000,
    usage: usage(over),
    now,
  })

describe("upload limits", () => {
  it("allows an ordinary upload", () => {
    expect(check({})).toEqual({ ok: true })
  })

  it("stops a member at the daily limit, but only on the same UTC day", () => {
    const full = { uploadsToday: MEMBER_UPLOADS_PER_DAY }
    expect(check(full)).toEqual({ ok: false, problem: "daily_limit" })
    expect(check(full, { kind: "avatar" })).toEqual({
      ok: false,
      problem: "daily_limit",
    })
    expect(check({ ...full, uploadDay: uploadDay(now) - 1 })).toEqual({
      ok: true,
    })
    expect(check({ uploadsToday: MEMBER_UPLOADS_PER_DAY - 1 })).toEqual({
      ok: true,
    })
  })

  it("stops a member who would pass their storage", () => {
    expect(check({ memberBytes: MEMBER_MAX_BYTES - 999_999 })).toEqual({
      ok: false,
      problem: "member_full",
    })
    expect(check({ memberBytes: MEMBER_MAX_BYTES - 1_000_000 })).toEqual({
      ok: true,
    })
  })

  it("stops everyone, admins too, when the site is full", () => {
    const full = { siteBytes: SITE_MAX_BYTES }
    expect(check(full)).toEqual({ ok: false, problem: "site_full" })
    expect(check(full, { isAdmin: true })).toEqual({
      ok: false,
      problem: "site_full",
    })
  })

  it("still lets people change their avatar when the site is full", () => {
    expect(
      check(
        { siteBytes: SITE_MAX_BYTES, memberBytes: MEMBER_MAX_BYTES },
        {
          kind: "avatar",
        },
      ),
    ).toEqual({ ok: true })
  })

  it("exempts admins from the per-member limits", () => {
    expect(
      check(
        { uploadsToday: 10_000, memberBytes: MEMBER_MAX_BYTES },
        { isAdmin: true },
      ),
    ).toEqual({ ok: true })
  })
})

describe("invite limits", () => {
  it("gives members the default until an admin raises it", () => {
    expect(invitesLeft({ isAdmin: false, inUse: 0, limit: null })).toBe(
      DEFAULT_INVITE_LIMIT,
    )
    expect(
      invitesLeft({ isAdmin: false, inUse: DEFAULT_INVITE_LIMIT, limit: null }),
    ).toBe(0)
    expect(invitesLeft({ isAdmin: false, inUse: 12, limit: 20 })).toBe(8)
    expect(invitesLeft({ isAdmin: false, inUse: 25, limit: 20 })).toBe(0)
  })

  it("never limits admins", () => {
    expect(invitesLeft({ isAdmin: true, inUse: 500, limit: null })).toBe(
      Number.POSITIVE_INFINITY,
    )
  })
})
