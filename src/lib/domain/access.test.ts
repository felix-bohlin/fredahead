import { describe, expect, it } from "vite-plus/test"
import { isPublicPath, loginRedirect } from "./access.ts"

describe("isPublicPath", () => {
  it.each([
    "/",
    "/login",
    "/link",
    "/language",
    "/invite/abc",
    "/claim/abc",
    "/l/abc",
    "/api/auth/passkey/login",
    "/api/device-link/status",
    "/dev/passkey",
    "/_app/immutable/x.js",
    "/robots.txt",
  ])("%s is public", (path) => {
    expect(isPublicPath(path)).toBe(true)
  })

  it.each([
    "/u/anna",
    "/messages",
    "/admin",
    "/approve",
    "/api/pulse",
    "/api/media",
    "/settings",
    "/loginx",
    "/invite",
    "/l",
  ])("%s needs a session", (path) => {
    expect(isPublicPath(path)).toBe(false)
  })
})

describe("loginRedirect", () => {
  it("keeps the destination", () => {
    expect(loginRedirect("/u/anna", "?tab=wall")).toBe(
      "/login?next=%2Fu%2Fanna%3Ftab%3Dwall",
    )
  })

  it("doesn't bother for the home page", () => {
    expect(loginRedirect("/", "")).toBe("/login")
  })
})
