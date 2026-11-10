/** Step 2 of logging in with a passkey (autofill or the button). */
import { verifyAuthenticationResponse } from "@simplewebauthn/server"
import { isoBase64URL } from "@simplewebauthn/server/helpers"
import { json } from "@sveltejs/kit"
import { isSameOriginRequest } from "#lib/domain/origins.ts"
import { safeBack } from "#lib/domain/redirects.ts"
import { deviceLabel } from "#lib/domain/ua.ts"
import { takeCeremony } from "#lib/server/auth/challenge.ts"
import { db } from "#lib/server/db/index.ts"
import {
  isSecure,
  jsonError,
  relyingParty,
  setLocaleCookie,
  setSessionCookie,
} from "#lib/server/http.ts"
import {
  completePasskeyLogin,
  credentialForLogin,
} from "#lib/server/services/auth.ts"
import type { RequestHandler } from "./$types"

type Body = {
  response?: { id?: string } & Record<string, unknown>
  next?: string
}

export const POST: RequestHandler = async ({ request, url, cookies }) => {
  if (!isSameOriginRequest(request, url)) return jsonError(403, "origin")
  const rp = relyingParty(url)
  if (!rp) return jsonError(403, "origin")
  const now = Date.now()
  const ceremony = await takeCeremony(db(), cookies, isSecure(url), now)
  if (ceremony?.purpose !== "login") return jsonError(400, "challenge")

  const body = (await request.json().catch(() => null)) as Body | null
  const credentialId = body?.response?.id
  if (typeof credentialId !== "string") return jsonError(400, "verify")

  const credential = await credentialForLogin(db(), credentialId)
  // The browser can tell the authenticator to forget a passkey we no longer know.
  if (!credential || credential.userStatus !== "active") {
    return jsonError(404, "unknown_credential", { credentialId, rpId: rp.rpID })
  }

  let verification
  try {
    verification = await verifyAuthenticationResponse({
      response: body!.response as unknown as Parameters<
        typeof verifyAuthenticationResponse
      >[0]["response"],
      expectedChallenge: ceremony.challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
      credential: {
        id: credential.id,
        publicKey: isoBase64URL.toBuffer(credential.publicKey),
        counter: credential.counter,
        transports: (credential.transports ?? undefined) as
          | AuthenticatorTransport[]
          | undefined,
      },
      requireUserVerification: false,
    })
  } catch {
    return jsonError(400, "verify")
  }
  if (!verification.verified) return jsonError(400, "verify")

  const { token } = await completePasskeyLogin(db(), {
    credentialId: credential.id,
    userId: credential.userId,
    previousCounter: credential.counter,
    newCounter: verification.authenticationInfo.newCounter,
    lastUsedAt: credential.lastUsedAt,
    uaLabel: deviceLabel(request.headers.get("user-agent")),
    now,
  })
  setSessionCookie(cookies, url, token)
  setLocaleCookie(cookies, credential.locale)
  return json({ redirect: safeBack(body?.next) })
}
