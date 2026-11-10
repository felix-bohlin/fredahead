/**
 * Step 1 of every passkey ceremony: options for the browser, plus a signed,
 * 5-minute cookie holding the challenge (and, for sign-up, the checked
 * details). Nothing is written to D1 here.
 */
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
} from "@simplewebauthn/server"
import { json } from "@sveltejs/kit"
import { isSameOriginRequest } from "#lib/domain/origins.ts"
import {
  fromBase64Url,
  isWellFormedToken,
  randomToken,
  sha256Hex,
} from "#lib/domain/tokens.ts"
import { startCeremony } from "#lib/server/auth/challenge.ts"
import { db } from "#lib/server/db/index.ts"
import { isSecure, jsonError, relyingParty } from "#lib/server/http.ts"
import {
  checkSignUp,
  listCredentials,
  userHandle,
} from "#lib/server/services/auth.ts"
import { claimInfo } from "#lib/server/services/birthday.ts"
import type { RequestHandler } from "./$types"

// EdDSA, ES256, RS256: what phones, laptops and security keys use.
const ALGORITHMS = [-8, -7, -257]

type Body =
  | { purpose: "login" }
  | {
      purpose: "register"
      invite: string
      displayName: string
      username: string
    }
  | { purpose: "add" }
  | { purpose: "claim"; claim: string }

export const POST: RequestHandler = async ({
  request,
  url,
  cookies,
  locals,
}) => {
  if (!isSameOriginRequest(request, url)) return jsonError(403, "origin")
  const rp = relyingParty(url)
  if (!rp) return jsonError(403, "origin")
  const body = (await request.json().catch(() => null)) as Body | null
  const now = Date.now()
  const secure = isSecure(url)

  switch (body?.purpose) {
    case "login": {
      const options = await generateAuthenticationOptions({
        rpID: rp.rpID,
        userVerification: "preferred",
      })
      await startCeremony(
        db(),
        cookies,
        secure,
        { purpose: "login", challenge: options.challenge },
        now,
      )
      return json(options)
    }

    case "register": {
      const check = await checkSignUp(db(), {
        inviteToken: String(body.invite ?? ""),
        displayName: String(body.displayName ?? ""),
        username: String(body.username ?? ""),
        now,
      })
      if (!check.ok) return jsonError(400, check.problem)
      const handle = randomToken(16)
      const options = await generateRegistrationOptions({
        rpName: "Fredahead",
        rpID: rp.rpID,
        userName: check.username,
        userDisplayName: check.displayName,
        userID: fromBase64Url(handle),
        attestationType: "none",
        authenticatorSelection: {
          residentKey: "required",
          userVerification: "preferred",
        },
        supportedAlgorithmIDs: ALGORITHMS,
      })
      await startCeremony(
        db(),
        cookies,
        secure,
        {
          purpose: "register",
          challenge: options.challenge,
          inviteHash: check.inviteHash,
          displayName: check.displayName,
          username: check.username,
          handle,
        },
        now,
      )
      return json(options)
    }

    case "add": {
      if (!locals.user) return jsonError(401, "login")
      const me = await userHandle(db(), locals.user.id)
      if (!me) return jsonError(401, "login")
      const existing = await listCredentials(db(), locals.user.id)
      const options = await generateRegistrationOptions({
        rpName: "Fredahead",
        rpID: rp.rpID,
        userName: me.username,
        userDisplayName: me.displayName,
        userID: fromBase64Url(me.handle),
        attestationType: "none",
        excludeCredentials: existing.map((c) => ({
          id: c.id,
          transports: (c.transports ?? undefined) as
            | AuthenticatorTransport[]
            | undefined,
        })),
        authenticatorSelection: {
          residentKey: "required",
          userVerification: "preferred",
        },
        supportedAlgorithmIDs: ALGORITHMS,
      })
      await startCeremony(
        db(),
        cookies,
        secure,
        {
          purpose: "add",
          challenge: options.challenge,
          userId: locals.user.id,
        },
        now,
      )
      return json(options)
    }

    case "claim": {
      const token = String(body.claim ?? "")
      const bp = isWellFormedToken(token) ? await claimInfo(db(), token) : null
      if (!bp) return jsonError(400, "used")
      const options = await generateRegistrationOptions({
        rpName: "Fredahead",
        rpID: rp.rpID,
        userName: bp.username,
        userDisplayName: bp.displayName,
        userID: fromBase64Url(bp.handle),
        attestationType: "none",
        authenticatorSelection: {
          residentKey: "required",
          userVerification: "preferred",
        },
        supportedAlgorithmIDs: ALGORITHMS,
      })
      await startCeremony(
        db(),
        cookies,
        secure,
        {
          purpose: "claim",
          challenge: options.challenge,
          claimHash: await sha256Hex(token),
        },
        now,
      )
      return json(options)
    }

    default:
      return jsonError(400, "purpose")
  }
}
