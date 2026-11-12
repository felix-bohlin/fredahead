/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
/**
 * The service worker does two things:
 * - When a page can't load because the network is gone, it shows
 *   /offline.html instead of the browser's error. It caches nothing else
 *   (pages, data and photos always come from the network), so it can never
 *   serve a stale app.
 * - Web Push: pushes arrive empty (see src/lib/server/push/send.ts), so it
 *   asks /api/push/summary what's new and shows that as one notification
 *   that each push replaces. A tap opens the page it's about. It also sets
 *   the installed app's icon badge.
 * - Sharing to Fredahead (the manifest's share_target, Android): photos
 *   shared from the gallery are kept for a moment in a cache of their own,
 *   and the composer takes them from there (client/share.ts).
 */
import { version } from "$app/env"
import { self as sw } from "$app/service-worker"
import { SHARE_CACHE } from "#lib/client/share.ts"
import { MAX_POST_PHOTOS } from "#lib/domain/feed.ts"

const CACHE = `fh-offline-${version}`
const OFFLINE = "/offline.html"

sw.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      // Static assets redirect /offline.html to /offline, and a browser won't
      // take a redirected response for a page: store a fresh copy instead.
      const response = await fetch(OFFLINE)
      if (!response.ok) throw new Error(`offline page: ${response.status}`)
      const cache = await caches.open(CACHE)
      await cache.put(
        OFFLINE,
        new Response(await response.blob(), {
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
      )
      await sw.skipWaiting()
    })(),
  )
})

sw.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key !== CACHE && key !== SHARE_CACHE) await caches.delete(key)
      await sw.clients.claim()
    })(),
  )
})

/**
 * A share from another app: keep its photos for the composer (in order),
 * then open it with the shared words. Without this worker the same POST
 * reaches the server (routes/share), which keeps the words only.
 */
async function keepShare(request: Request) {
  const form = await request.formData()
  const text = ["title", "text", "url"]
    .map((key) => form.get(key))
    .filter(
      (value): value is string =>
        typeof value === "string" && value.trim() !== "",
    )
    .join(" ")
  const files = form
    .getAll("photos")
    .filter((value): value is File => value instanceof File && value.size > 0)
    .slice(0, MAX_POST_PHOTOS)
  await caches.delete(SHARE_CACHE)
  if (files.length) {
    const cache = await caches.open(SHARE_CACHE)
    for (const [i, file] of files.entries())
      await cache.put(
        `/share/${i}`,
        new Response(file, {
          headers: {
            "content-type": file.type,
            "x-name": encodeURIComponent(file.name),
          },
        }),
      )
  }
  const target = new URL("/", request.url)
  if (files.length) target.searchParams.set("share", "photos")
  if (text) target.searchParams.set("text", text.slice(0, 2000))
  target.hash = "fh-compose"
  return Response.redirect(target.href, 303)
}

sw.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url)
  if (event.request.method === "POST" && url.pathname === "/share") {
    event.respondWith(keepShare(event.request))
    return
  }
  if (event.request.mode !== "navigate") return
  event.respondWith(
    fetch(event.request).catch(
      async () => (await caches.match(OFFLINE)) ?? Response.error(),
    ),
  )
})

type Summary = {
  title: string
  body: string
  url: string
  tag: string
  count?: number
}

sw.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      // Shown if the summary can't be had (offline, logged out): every push
      // must show something.
      let note: Summary = {
        title: "Fredahead",
        body: "Något nytt på Fredahead",
        url: "/notifications",
        tag: "fredahead",
      }
      try {
        const response = await fetch("/api/push/summary", {
          credentials: "same-origin",
          cache: "no-store",
        })
        if (response.ok) note = (await response.json()) as Summary
        // Logged out on this device: stop the pushes here.
        else if (response.status === 401)
          await (
            await sw.registration.pushManager.getSubscription()
          )?.unsubscribe()
      } catch {
        // Keep the fallback.
      }
      // The installed app's icon shows the count too (where supported).
      if (typeof note.count === "number" && "setAppBadge" in sw.navigator)
        await sw.navigator.setAppBadge(note.count).catch(() => {})
      await sw.registration.showNotification(note.title, {
        body: note.body,
        tag: note.tag,
        data: { url: note.url },
        icon: "/icon-192.png",
        badge: "/icon-192.png",
      })
    })(),
  )
})

sw.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const url = new URL(
    (event.notification.data as { url?: string } | null)?.url ?? "/",
    sw.location.origin,
  ).href
  event.waitUntil(
    (async () => {
      const windows = await sw.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      })
      const open = windows.find(
        (client) => new URL(client.url).origin === sw.location.origin,
      )
      if (open) {
        await open.focus()
        await open.navigate(url)
      } else await sw.clients.openWindow(url)
    })(),
  )
})
