/**
 * Step 2 of sign-up (from an invite), "save a passkey on this device", and
 * the birthday person's claim (from the printed card).
 */
import { verifyRegistrationResponse } from "@simplewebauthn/server"
import { isoBase64URL } from "@simplewebauthn/server/helpers"
import { json } from "@sveltejs/kit"
import { isSameOriginRequest } from "#lib/domain/origins.ts"
import { deviceLabel } from "#lib/domain/ua.ts"
import { getLocale } from "#lib/paraglide/runtime.js"
import { takeCeremony } from "#lib/server/auth/challenge.ts"
import { db } from "#lib/server/db/index.ts"
import {
  isSecure,
  jsonError,
  relyingParty,
  setSessionCookie,
} from "#lib/server/http.ts"
import {
  addCredential,
  registerFromInvite,
  type VerifiedCredential,
} from "#lib/server/services/auth.ts"
import { claimAccount } from "#lib/server/services/birthday.ts"
import type { RequestHandler } from "./$types"

export const POST: RequestHandler = async ({
  request,
  url,
  cookies,
  locals,
}) => {
  if (!isSameOriginRequest(request, url)) return jsonError(403, "origin")
  const rp = relyingParty(url)
  if (!rp) return jsonError(403, "origin")
  const now = Date.now()
  const ceremony = await takeCeremony(db(), cookies, isSecure(url), now)
  if (!ceremony || ceremony.purpose === "login")
    return jsonError(400, "challenge")

  const body = (await request.json().catch(() => null)) as {
    response?: unknown
  } | null
  let verification
  try {
    verification = await verifyRegistrationResponse({
      response: body?.response as Parameters<
        typeof verifyRegistrationResponse
      >[0]["response"],
      expectedChallenge: ceremony.challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
      requireUserVerification: false,
    })
  } catch {
    return jsonError(400, "verify")
  }
  if (!verification.verified) return jsonError(400, "verify")

  const info = verification.registrationInfo
  const credential: VerifiedCredential = {
    id: info.credential.id,
    publicKey: isoBase64URL.fromBuffer(info.credential.publicKey),
    counter: info.credential.counter,
    transports: info.credential.transports ?? null,
    deviceType: info.credentialDeviceType,
    backedUp: info.credentialBackedUp,
    aaguid: info.aaguid,
    label: deviceLabel(request.headers.get("user-agent")),
  }

  if (ceremony.purpose === "add") {
    if (locals.user?.id !== ceremony.userId) return jsonError(401, "login")
    await addCredential(db(), ceremony.userId, credential, now)
    return json({ ok: true })
  }

  if (ceremony.purpose === "claim") {
    const claimed = await claimAccount(db(), {
      claimHash: ceremony.claimHash,
      credential,
      locale: getLocale(),
      uaLabel: credential.label,
      now,
    })
    if (!claimed.ok) return jsonError(409, claimed.problem)
    setSessionCookie(cookies, url, claimed.token)
    return json({ redirect: "/reveal" })
  }

  const result = await registerFromInvite(db(), {
    inviteHash: ceremony.inviteHash,
    displayName: ceremony.displayName,
    username: ceremony.username,
    handle: ceremony.handle,
    credential,
    locale: getLocale(),
    uaLabel: credential.label,
    now,
  })
  if (!result.ok) return jsonError(409, result.problem)
  setSessionCookie(cookies, url, result.token)
  return json({ redirect: "/" })
}
