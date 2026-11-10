/**
 * The WebAuthn ceremony state between "get options" and "verify": a signed,
 * 5-minute, httpOnly cookie. Nothing touches D1 until a ceremony succeeds.
 */
import type { Cookies } from "@sveltejs/kit"
import { MINUTE } from "#lib/domain/time.ts"
import type { Db } from "../db/client.ts"
import { cookieKey } from "./keys.ts"
import { readSignedValue, signValue } from "./signed.ts"

export type Ceremony =
  | { purpose: "login"; challenge: string; exp: number }
  | {
      purpose: "register"
      challenge: string
      exp: number
      inviteHash: string
      displayName: string
      username: string
      handle: string
    }
  | { purpose: "add"; challenge: string; exp: number; userId: number }
  /** The birthday person taking over their account (the printed card). */
  | { purpose: "claim"; challenge: string; exp: number; claimHash: string }

const TTL = 5 * MINUTE

function cookieName(secure: boolean) {
  return secure ? "__Host-fh_wa" : "fh_wa"
}

type CeremonyInput = Ceremony extends infer C
  ? C extends Ceremony
    ? Omit<C, "exp">
    : never
  : never

export async function startCeremony(
  db: Db,
  cookies: Cookies,
  secure: boolean,
  ceremony: CeremonyInput,
  now: number,
): Promise<void> {
  const value = await signValue(await cookieKey(db), {
    ...ceremony,
    exp: now + TTL,
  })
  cookies.set(cookieName(secure), value, {
    path: "/",
    httpOnly: true,
    secure,
    sameSite: "strict",
    maxAge: TTL / 1000,
  })
}

/** Reads and clears the ceremony; a challenge is good for one attempt only. */
export async function takeCeremony(
  db: Db,
  cookies: Cookies,
  secure: boolean,
  now: number,
): Promise<Ceremony | null> {
  const name = cookieName(secure)
  const ceremony = await readSignedValue<Ceremony>(
    await cookieKey(db),
    cookies.get(name),
    now,
  )
  cookies.delete(name, { path: "/", secure })
  return ceremony
}
