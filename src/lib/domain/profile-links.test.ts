import { describe, expect, it } from "vite-plus/test"
import { profileUsername } from "./profile-links.ts"

const origin = "https://fredahead.test"
const at = (path: string) => profileUsername(new URL(path, origin), origin)

describe("profileUsername", () => {
  it("reads the username from a profile link", () => {
    expect(at("/u/anna")).toBe("anna")
    expect(at("/u/anna/")).toBe("anna")
    expect(at("/u/anna#s-12")).toBe("anna")
  })

  it("ignores the pages under a profile and everything else", () => {
    expect(at("/u/anna/friends")).toBeNull()
    expect(at("/u/anna/book")).toBeNull()
    expect(at("/u/")).toBeNull()
    expect(at("/members")).toBeNull()
  })

  it("ignores other sites", () => {
    expect(
      profileUsername(new URL("https://elsewhere.test/u/anna"), origin),
    ).toBeNull()
  })
})
