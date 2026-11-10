/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
/**
 * The service worker does one thing: when a page can't load because the
 * network is gone, it shows /offline.html instead of the browser's error.
 * It caches nothing else (pages, data and photos always come from the
 * network), so it can never serve a stale app.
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
