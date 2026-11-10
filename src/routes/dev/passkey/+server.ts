/**
 * Day-1 spike: proves @simplewebauthn/server runs inside workerd.
 * Throwaway storage (cookies) on purpose; the real flow stores challenges in
 * signed cookies and credentials in D1.
 */
import { error, json } from "@sveltejs/kit"
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server"
import { isoBase64URL } from "@simplewebauthn/server/helpers"
import { env } from "cloudflare:workers"
import type { RequestHandler } from "./$types"

const COOKIE = { path: "/dev", httpOnly: true, sameSite: "strict" } as const

export const POST: RequestHandler = async ({ request, url, cookies }) => {
  // +layout.server.ts guards pages only; endpoints need their own check.
  if (env.ENVIRONMENT !== "development") error(404)
  const body = (await request.json()) as { step: string; response?: unknown }
  const rpID = url.hostname
  const origin = url.origin

  switch (body.step) {
    case "register-options": {
      const options = await generateRegistrationOptions({
        rpName: "Fredahead (spike)",
        rpID,
        userName: "spike",
        attestationType: "none",
        authenticatorSelection: {
          residentKey: "required",
          userVerification: "preferred",
        },
      })
      cookies.set("spike_challenge", options.challenge, COOKIE)
      return json(options)
    }
    case "register-verify": {
      const verification = await verifyRegistrationResponse({
        response: body.response as never,
        expectedChallenge: cookies.get("spike_challenge") ?? "",
        expectedOrigin: origin,
        expectedRPID: rpID,
      })
      if (!verification.verified) error(400, "not verified")
      const { credential } = verification.registrationInfo
      cookies.set(
        "spike_cred",
        JSON.stringify({
          id: credential.id,
          publicKey: isoBase64URL.fromBuffer(credential.publicKey),
          counter: credential.counter,
        }),
        COOKIE,
      )
      return json({ verified: true, credentialId: credential.id })
    }
    case "login-options": {
      const options = await generateAuthenticationOptions({
        rpID,
        userVerification: "preferred",
      })
      cookies.set("spike_challenge", options.challenge, COOKIE)
      return json(options)
    }
    case "login-verify": {
      const stored = JSON.parse(cookies.get("spike_cred") ?? "null") as {
        id: string
        publicKey: string
        counter: number
      } | null
      if (!stored) error(400, "register first")
      const verification = await verifyAuthenticationResponse({
        response: body.response as never,
        expectedChallenge: cookies.get("spike_challenge") ?? "",
        expectedOrigin: origin,
        expectedRPID: rpID,
        credential: {
          id: stored.id,
          publicKey: isoBase64URL.toBuffer(stored.publicKey),
          counter: stored.counter,
        },
      })
      return json({ verified: verification.verified })
    }
    default:
      error(400, "unknown step")
  }
}
