import { describe, expect, it } from "vite-plus/test"
import {
  canonicalRedirect,
  isAllowedOrigin,
  isSameOriginRequest,
  parseOrigins,
  relyingPartyFor,
} from "./origins.ts"

const PROD = parseOrigins("https://fredahead.party")
const PREVIEW = parseOrigins(
  " https://*.fredahead.party, https://*-fredahead.felix-bohlin.workers.dev ,",
)

describe("parseOrigins", () => {
  it("trims and drops empties", () => {
    expect(parseOrigins(" https://a.example , ,https://b.example")).toEqual([
      "https://a.example",
      "https://b.example",
    ])
  })
})

describe("isAllowedOrigin", () => {
  it("matches exact origins", () => {
    expect(isAllowedOrigin("https://fredahead.party", PROD)).toBe(true)
    expect(isAllowedOrigin("http://fredahead.party", PROD)).toBe(false)
    expect(isAllowedOrigin("https://evil.party", PROD)).toBe(false)
  })

  it.each([
    "https://pr-12.fredahead.party",
    "https://1e56e3a8.fredahead.party",
    "https://pr-12-fredahead.felix-bohlin.workers.dev",
    "https://a1b2c3d4-fredahead.felix-bohlin.workers.dev",
  ])("accepts preview origin %s", (origin) => {
    expect(isAllowedOrigin(origin, PREVIEW)).toBe(true)
  })

  it.each([
    // the production apex is not a preview
    "https://fredahead.party",
    // two labels, lookalikes, wrong scheme on the custom domain
    "https://a.pr-12.fredahead.party",
    "https://pr-12.fredahead.party.evil.example",
    "https://evilfredahead.party",
    "http://pr-12.fredahead.party",
    // bare worker host has no preview label
    "https://fredahead.felix-bohlin.workers.dev",
    // two labels in front
    "https://x.pr-12-fredahead.felix-bohlin.workers.dev",
    // lookalike suffix
    "https://pr-12-fredahead.felix-bohlin.workers.dev.evil.example",
    "https://pr-12-notfredahead-fredahead.felix-bohlin.workers.dev.evil",
    // scheme, port, path
    "http://pr-12-fredahead.felix-bohlin.workers.dev",
    "https://pr-12-fredahead.felix-bohlin.workers.dev:8443",
    "https://pr-12-fredahead.felix-bohlin.workers.dev/path",
    // garbage
    "",
    "null",
  ])("rejects %j", (origin) => {
    expect(isAllowedOrigin(origin, PREVIEW)).toBe(false)
  })
})

describe("canonicalRedirect", () => {
  const canonical = "https://fredahead.party"

  it("redirects other hosts, keeping path and query", () => {
    expect(
      canonicalRedirect(
        new URL("https://fredahead.felix-bohlin.workers.dev/u/anna?tab=wall"),
        canonical,
      ),
    ).toBe("https://fredahead.party/u/anna?tab=wall")
  })

  it("leaves the canonical host, local hosts and unset config alone", () => {
    expect(
      canonicalRedirect(new URL("https://fredahead.party/x"), canonical),
    ).toBe(null)
    expect(
      canonicalRedirect(new URL("http://localhost:8787/"), canonical),
    ).toBe(null)
    expect(
      canonicalRedirect(new URL("http://127.0.0.1:5173/"), canonical),
    ).toBe(null)
    expect(
      canonicalRedirect(
        new URL("https://pr-1-fredahead.felix-bohlin.workers.dev/"),
        "",
      ),
    ).toBe(null)
  })
})

describe("relyingPartyFor", () => {
  const prod = { ORIGINS: "https://fredahead.party", RP_ID: "fredahead.party" }
  const preview = { ORIGINS: "https://*.fredahead.party", RP_ID: "" }

  it("uses the configured RP ID for an allowed origin", () => {
    expect(
      relyingPartyFor(new URL("https://fredahead.party/login"), prod),
    ).toEqual({
      origin: "https://fredahead.party",
      rpID: "fredahead.party",
    })
  })

  it("falls back to the hostname when RP_ID is empty", () => {
    expect(
      relyingPartyFor(new URL("https://pr-3.fredahead.party/x"), preview),
    ).toEqual({
      origin: "https://pr-3.fredahead.party",
      rpID: "pr-3.fredahead.party",
    })
  })

  it("refuses origins that aren't allowed", () => {
    expect(relyingPartyFor(new URL("https://evil.example/"), prod)).toBe(null)
    expect(
      relyingPartyFor(new URL("https://pr-3.fredahead.party/"), prod),
    ).toBe(null)
  })
})

describe("isSameOriginRequest", () => {
  const url = new URL("https://fredahead.party/api/auth/passkey/login")
  it("needs a matching Origin header", () => {
    const ok = new Request(url, {
      method: "POST",
      headers: { origin: "https://fredahead.party" },
    })
    const cross = new Request(url, {
      method: "POST",
      headers: { origin: "https://evil.example" },
    })
    const none = new Request(url, { method: "POST" })
    expect(isSameOriginRequest(ok, url)).toBe(true)
    expect(isSameOriginRequest(cross, url)).toBe(false)
    expect(isSameOriginRequest(none, url)).toBe(false)
  })
})
