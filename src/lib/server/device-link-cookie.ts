import type { Cookies } from "@sveltejs/kit"
import { DEVICE_LINK_TTL_MS } from "#lib/domain/device-link.ts"

/** The computer's proof that it asked for the code: "<id>.<poll secret>", httpOnly. */
function name(secure: boolean) {
  return secure ? "__Host-fh_dl" : "fh_dl"
}

export function setDeviceLinkCookie(
  cookies: Cookies,
  secure: boolean,
  id: string,
  pollSecret: string,
) {
  cookies.set(name(secure), `${id}.${pollSecret}`, {
    path: "/",
    httpOnly: true,
    secure,
    sameSite: "strict",
    maxAge: DEVICE_LINK_TTL_MS / 1000,
  })
}

export function readDeviceLinkCookie(cookies: Cookies, secure: boolean) {
  const [id, pollSecret] = (cookies.get(name(secure)) ?? "").split(".")
  return id && pollSecret ? { id, pollSecret } : null
}

export function clearDeviceLinkCookie(cookies: Cookies, secure: boolean) {
  cookies.delete(name(secure), { path: "/", secure })
}
