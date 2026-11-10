import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vite-plus/test"
import { DEVICE_LINK_TTL_MS } from "../../src/lib/domain/device-link.ts"
import {
  checkSession,
  clearSessionCache,
} from "../../src/lib/server/auth/session.ts"
import {
  claimDeviceLink,
  createDeviceLink,
  decideDeviceLink,
  deviceLinkStatusFor,
  pendingDeviceLink,
} from "../../src/lib/server/services/device-link.ts"
import { freshDb } from "./d1.ts"
import { makeUser } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
})
afterAll(() => env.dispose())
beforeEach(() => clearSessionCache())

const now = Date.UTC(2026, 10, 23, 18)
let ipCounter = 0
const computer = () => ({
  now,
  requesterLabel: "Windows · Edge",
  requesterGeo: "Göteborg, SE",
  ip: `10.0.0.${++ipCounter}`,
})

async function newLink() {
  const link = await createDeviceLink(env.db, computer())
  if (!link.ok) throw new Error(link.problem)
  return link
}

describe("device links", () => {
  it("approve → the computer claims a session for the approver, once", async () => {
    const anna = await makeUser(env.db, { displayName: "Anna" })
    const link = await newLink()

    expect(await pendingDeviceLink(env.db, link.code, now)).toMatchObject({
      requesterLabel: "Windows · Edge",
      requesterGeo: "Göteborg, SE",
    })
    expect(
      await deviceLinkStatusFor(env.db, {
        id: link.id,
        pollSecret: link.pollSecret,
        now,
      }),
    ).toBe("pending")

    expect(
      await decideDeviceLink(env.db, {
        code: link.code,
        approverId: anna,
        approve: true,
        now: now + 1000,
      }),
    ).toBe("approved")
    expect(
      await deviceLinkStatusFor(env.db, {
        id: link.id,
        pollSecret: link.pollSecret,
        now: now + 2000,
      }),
    ).toBe("approved")

    const claim = await claimDeviceLink(env.db, {
      id: link.id,
      pollSecret: link.pollSecret,
      uaLabel: null,
      now: now + 3000,
    })
    if (!claim.ok) throw new Error(claim.problem)
    expect(claim.userId).toBe(anna)
    const session = await checkSession(env.db, claim.token, now + 4000)
    expect(session).toMatchObject({ status: "valid", user: { id: anna } })

    expect(
      await claimDeviceLink(env.db, {
        id: link.id,
        pollSecret: link.pollSecret,
        uaLabel: null,
        now: now + 5000,
      }),
    ).toEqual({
      ok: false,
      problem: "consumed",
    })
  })

  it("the code alone is useless: claiming needs the poll secret", async () => {
    const anna = await makeUser(env.db)
    const link = await newLink()
    await decideDeviceLink(env.db, {
      code: link.code,
      approverId: anna,
      approve: true,
      now,
    })
    expect(
      await claimDeviceLink(env.db, {
        id: link.id,
        pollSecret: "wrong-secret-wrong-secret-wrong-secret-xx",
        uaLabel: null,
        now,
      }),
    ).toEqual({
      ok: false,
      problem: "unknown",
    })
    expect(
      await deviceLinkStatusFor(env.db, {
        id: link.id,
        pollSecret: "nope",
        now,
      }),
    ).toBe("unknown")
  })

  it("can't be claimed before approval or after denial", async () => {
    const anna = await makeUser(env.db)
    const link = await newLink()
    expect(
      await claimDeviceLink(env.db, { ...link, uaLabel: null, now }),
    ).toEqual({ ok: false, problem: "pending" })
    expect(
      await decideDeviceLink(env.db, {
        code: link.code,
        approverId: anna,
        approve: false,
        now,
      }),
    ).toBe("denied")
    expect(
      await claimDeviceLink(env.db, { ...link, uaLabel: null, now }),
    ).toEqual({ ok: false, problem: "denied" })
    // A decided code can't be decided again.
    expect(
      await decideDeviceLink(env.db, {
        code: link.code,
        approverId: anna,
        approve: true,
        now,
      }),
    ).toBe("gone")
  })

  it("expire after five minutes, even once approved", async () => {
    const anna = await makeUser(env.db)
    const late = await newLink()
    expect(
      await decideDeviceLink(env.db, {
        code: late.code,
        approverId: anna,
        approve: true,
        now: now + DEVICE_LINK_TTL_MS,
      }),
    ).toBe("gone")
    expect(
      await pendingDeviceLink(env.db, late.code, now + DEVICE_LINK_TTL_MS),
    ).toBe(null)

    const slow = await newLink()
    await decideDeviceLink(env.db, {
      code: slow.code,
      approverId: anna,
      approve: true,
      now,
    })
    expect(
      await claimDeviceLink(env.db, {
        ...slow,
        uaLabel: null,
        now: now + DEVICE_LINK_TTL_MS,
      }),
    ).toEqual({
      ok: false,
      problem: "expired",
    })
  })

  it("limit how many codes one network can open", async () => {
    const ip = "192.0.2.77"
    for (let i = 0; i < 5; i++) {
      expect((await createDeviceLink(env.db, { ...computer(), ip })).ok).toBe(
        true,
      )
    }
    expect(await createDeviceLink(env.db, { ...computer(), ip })).toEqual({
      ok: false,
      problem: "rate_limited",
    })
    // …but only within the window.
    expect(
      (
        await createDeviceLink(env.db, {
          ...computer(),
          ip,
          now: now + 11 * 60_000,
        })
      ).ok,
    ).toBe(true)
  })
})
