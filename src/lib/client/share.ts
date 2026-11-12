/**
 * Photos shared to Fredahead from another app (the manifest's share_target):
 * the service worker keeps them in this cache, and the composer takes them
 * once (then they're gone).
 */
export const SHARE_CACHE = "fh-share"

export async function takeSharedPhotos(): Promise<File[]> {
  if (!("caches" in globalThis)) return []
  try {
    const cache = await caches.open(SHARE_CACHE)
    const files: File[] = []
    for (const request of await cache.keys()) {
      const response = await cache.match(request)
      if (!response) continue
      const blob = await response.blob()
      const name = decodeURIComponent(response.headers.get("x-name") ?? "photo")
      files.push(new File([blob], name, { type: blob.type }))
    }
    await caches.delete(SHARE_CACHE)
    return files
  } catch {
    return []
  }
}
