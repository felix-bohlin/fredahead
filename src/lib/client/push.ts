/**
 * Turning Web Push on and off for this device. The server's public key
 * comes from GET /api/push; the subscription goes to POST /api/push.
 */
import { fromBase64Url } from "#lib/domain/tokens.ts"

export type PushState =
  /** No service worker, Push API or notifications in this browser. */
  | "unsupported"
  /** iPhone/iPad in a browser tab: push only works from the home screen. */
  | "install_first"
  | "denied"
  | "off"
  | "on"

function isIosTab() {
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  return ios && !matchMedia("(display-mode: standalone)").matches
}

export async function pushState(): Promise<PushState> {
  if (
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  )
    return isIosTab() ? "install_first" : "unsupported"
  if (Notification.permission === "denied") return "denied"
  const registration = await navigator.serviceWorker.ready
  return (await registration.pushManager.getSubscription()) ? "on" : "off"
}

export async function enablePush(): Promise<PushState> {
  if ((await Notification.requestPermission()) !== "granted") return pushState()
  const registration = await navigator.serviceWorker.ready
  const { publicKey } = (await (await fetch("/api/push")).json()) as {
    publicKey: string
  }
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: fromBase64Url(publicKey),
  })
  const response = await fetch("/api/push", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(subscription.toJSON()),
  })
  if (!response.ok) {
    await subscription.unsubscribe()
    throw new Error(`push subscribe: ${response.status}`)
  }
  return "on"
}

export async function disablePush(): Promise<PushState> {
  const registration = await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.getSubscription()
  if (subscription) {
    await fetch("/api/push", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    })
    await subscription.unsubscribe()
  }
  return pushState()
}
