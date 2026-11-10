import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import { fromBase64Url } from "../../src/lib/domain/tokens.ts"
import { pushSubscriptions } from "../../src/lib/server/db/schema.ts"
import {
  collectPushes,
  MAX_PUSH_RECIPIENTS,
  wantPush,
} from "../../src/lib/server/push/queue.ts"
import { sendPushes } from "../../src/lib/server/push/send.ts"
import {
  forgetVapid,
  vapid,
  vapidAuthorization,
} from "../../src/lib/server/push/vapid.ts"
import { sendMessage } from "../../src/lib/server/services/messages.ts"
import {
  deviceCount,
  isPushEndpoint,
  removeSubscription,
  saveSubscription,
} from "../../src/lib/server/services/push.ts"
import { freshDb } from "./d1.ts"
import { makeUser } from "./fixtures.ts"

let env: Awaited<ReturnType<typeof freshDb>>
beforeAll(async () => {
  env = await freshDb()
  forgetVapid()
})
afterAll(() => env.dispose())

const now = Date.UTC(2027, 4, 2, 12)

describe("VAPID", () => {
  it("makes one key pair, kept, and signs a token the public key verifies", async () => {
    const key = await vapid(env.db)
    forgetVapid()
    expect((await vapid(env.db)).publicKey).toBe(key.publicKey)
    expect(fromBase64Url(key.publicKey)).toHaveLength(65)

    const header = await vapidAuthorization(
      key,
      "https://push.example/send/abc",
      now,
    )
    const match = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(
      header,
    )
    expect(match).not.toBeNull()
    const [, head, body, signature, k] = match!
    expect(k).toBe(key.publicKey)
    const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(body)))
    expect(claims).toEqual({
      aud: "https://push.example",
      exp: Math.floor(now / 1000) + 12 * 3600,
      sub: "https://fredahead.party",
    })
    const publicKey = await crypto.subtle.importKey(
      "raw",
      fromBase64Url(key.publicKey),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    )
    expect(
      await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        publicKey,
        fromBase64Url(signature),
        new TextEncoder().encode(`${head}.${body}`),
      ),
    ).toBe(true)
    // Reused within the hour for the same push service.
    expect(
      await vapidAuthorization(key, "https://push.example/other", now + 1000),
    ).toBe(header)
  })
})

describe("subscriptions", () => {
  it("are https endpoints, one row per device, moving with the member", async () => {
    const anna = await makeUser(env.db)
    const bo = await makeUser(env.db)
    expect(isPushEndpoint("http://insecure.example/x")).toBe(false)
    expect(isPushEndpoint("not a url")).toBe(false)
    expect(
      await saveSubscription(
        env.db,
        anna,
        { endpoint: "javascript:alert(1)" },
        now,
      ),
    ).toBe(false)
    const endpoint = "https://push.example/send/device-1"
    expect(
      await saveSubscription(
        env.db,
        anna,
        { endpoint, p256dh: "k", auth: "a" },
        now,
      ),
    ).toBe(true)
    expect(await deviceCount(env.db, anna)).toBe(1)
    // The same phone, now logged in as Bo.
    await saveSubscription(env.db, bo, { endpoint }, now)
    expect(await deviceCount(env.db, anna)).toBe(0)
    expect(await deviceCount(env.db, bo)).toBe(1)
    await removeSubscription(env.db, anna, endpoint)
    expect(await deviceCount(env.db, bo)).toBe(1)
    await removeSubscription(env.db, bo, endpoint)
    expect(await deviceCount(env.db, bo)).toBe(0)
  })
})

describe("sending", () => {
  it("posts an empty push with VAPID, and forgets devices the push service dropped", async () => {
    const cia = await makeUser(env.db)
    await saveSubscription(
      env.db,
      cia,
      { endpoint: "https://push.example/send/ok" },
      now,
    )
    await saveSubscription(
      env.db,
      cia,
      { endpoint: "https://push.example/send/gone" },
      now,
    )
    const calls: { url: string; init: RequestInit }[] = []
    const result = await sendPushes(env.db, [cia], {
      now,
      fetch: async (url, init) => {
        calls.push({ url, init })
        return new Response(null, { status: url.endsWith("gone") ? 410 : 201 })
      },
    })
    expect(result).toEqual({ sent: 1, gone: 1, failed: 0 })
    const headers = calls[0].init.headers as Record<string, string>
    expect(calls[0].init.method).toBe("POST")
    expect(calls[0].init.body).toBeUndefined()
    expect(headers.authorization).toMatch(/^vapid t=.+, k=.+$/)
    expect(headers.ttl).toBe("86400")
    const left = await env.db
      .select({ endpoint: pushSubscriptions.endpoint })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, cia))
    expect(left).toEqual([{ endpoint: "https://push.example/send/ok" }])
  })

  it("collects recipients inside a request only, capped", async () => {
    // Outside a request: nothing to collect, nothing breaks.
    wantPush([1, 2])
    const { recipients } = await collectPushes(async () => {
      wantPush([1, 2])
      wantPush([2, 3])
      wantPush(Array.from({ length: 100 }, (_, i) => i + 10))
    })
    expect(recipients.slice(0, 3)).toEqual([1, 2, 3])
    expect(recipients).toHaveLength(MAX_PUSH_RECIPIENTS)

    // A private message names its recipient.
    const dan = await makeUser(env.db)
    const eva = await makeUser(env.db)
    const sent = await collectPushes(() =>
      sendMessage(env.db, {
        sender: { id: dan, role: "member", status: "active" },
        toId: eva,
        body: "Hej!",
        now,
      }),
    )
    expect(sent.recipients).toEqual([eva])
  })
})
