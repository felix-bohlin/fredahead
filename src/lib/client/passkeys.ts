/**
 * Browser side of the passkey ceremonies: get options, run WebAuthn, send the
 * result. Returns plain outcomes the pages turn into translated messages.
 */
import {
  browserSupportsWebAuthn,
  browserSupportsWebAuthnAutofill,
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser"

export { browserSupportsWebAuthn, browserSupportsWebAuthnAutofill }

type Outcome<T> = ({ ok: true } & T) | { ok: false; error: string }

async function postJson(path: string, body: unknown) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  return { ok: res.ok, status: res.status, data }
}

/** NotAllowedError is what browsers throw when the person cancels or times out. */
function ceremonyError(error: unknown): string {
  const name = (error as { name?: string; cause?: { name?: string } })?.name
  const cause = (error as { cause?: { name?: string } })?.cause?.name
  if (name === "AbortError" || cause === "AbortError") return "aborted"
  if (name === "NotAllowedError" || cause === "NotAllowedError")
    return "cancelled"
  return "failed"
}

export async function loginWithPasskey(options: {
  autofill: boolean
  next: string
}): Promise<Outcome<{ redirect: string }>> {
  const start = await postJson("/api/auth/passkey/options", {
    purpose: "login",
  })
  if (!start.ok)
    return { ok: false, error: String(start.data.error ?? "failed") }

  let response
  try {
    response = await startAuthentication({
      optionsJSON: start.data as unknown as Parameters<
        typeof startAuthentication
      >[0]["optionsJSON"],
      useBrowserAutofill: options.autofill,
    })
  } catch (error) {
    return { ok: false, error: ceremonyError(error) }
  }

  const finish = await postJson("/api/auth/passkey/login", {
    response,
    next: options.next,
  })
  if (finish.ok)
    return { ok: true, redirect: String(finish.data.redirect ?? "/") }
  if (finish.data.error === "unknown_credential") {
    // Let the passkey manager hide a passkey we don't know any more.
    const signal = (
      PublicKeyCredential as unknown as {
        signalUnknownCredential?: (o: {
          rpId: string
          credentialId: string
        }) => Promise<void>
      }
    ).signalUnknownCredential
    await signal?.({
      rpId: String(finish.data.rpId),
      credentialId: String(finish.data.credentialId),
    }).catch(() => {})
  }
  return { ok: false, error: String(finish.data.error ?? "failed") }
}

async function register(
  body: Record<string, unknown>,
): Promise<Outcome<{ redirect?: string }>> {
  const start = await postJson("/api/auth/passkey/options", body)
  if (!start.ok)
    return { ok: false, error: String(start.data.error ?? "failed") }

  let response
  try {
    response = await startRegistration({
      optionsJSON: start.data as unknown as Parameters<
        typeof startRegistration
      >[0]["optionsJSON"],
    })
  } catch (error) {
    return { ok: false, error: ceremonyError(error) }
  }

  const finish = await postJson("/api/auth/passkey/register", { response })
  if (!finish.ok)
    return { ok: false, error: String(finish.data.error ?? "failed") }
  return { ok: true, redirect: finish.data.redirect as string | undefined }
}

export function signUpWithPasskey(details: {
  invite: string
  displayName: string
  username: string
}) {
  return register({ purpose: "register", ...details })
}

export function addPasskey() {
  return register({ purpose: "add" })
}

/** The birthday person's first passkey, from the claim link on the card. */
export function claimWithPasskey(claim: string) {
  return register({ purpose: "claim", claim })
}
