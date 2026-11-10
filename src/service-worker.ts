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
 *   that each push replaces. A tap opens the page it's about.
 */
import { version } from "$app/env"
import { self as sw } from "$app/service-worker"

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
        if (key !== CACHE) await caches.delete(key)
      await sw.clients.claim()
    })(),
  )
})

sw.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return
  event.respondWith(
    fetch(event.request).catch(
      async () => (await caches.match(OFFLINE)) ?? Response.error(),
    ),
  )
})

type Summary = { title: string; body: string; url: string; tag: string }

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
