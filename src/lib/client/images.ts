/**
 * Resizes and re-encodes an image in the browser before upload: WebP where
 * the canvas can encode it, JPEG where it can't (Safari). Re-encoding drops
 * EXIF, so photos don't carry GPS positions; orientation is applied first.
 */
import {
  centerSquare,
  fitWithin,
  IMAGE_SPECS,
  type ImageKind,
  type Size,
} from "#lib/domain/images.ts"

export interface PreparedImage extends Size {
  full: Blob
  thumb: Blob
}

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement

function makeCanvas(size: Size): AnyCanvas {
  if (typeof OffscreenCanvas !== "undefined")
    return new OffscreenCanvas(size.width, size.height)
  const canvas = document.createElement("canvas")
  canvas.width = size.width
  canvas.height = size.height
  return canvas
}

function toBlob(canvas: AnyCanvas, type: string, quality: number) {
  if ("convertToBlob" in canvas) return canvas.convertToBlob({ type, quality })
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("encode"))),
      type,
      quality,
    ),
  )
}

async function encode(canvas: AnyCanvas, quality: number) {
  const webp = await toBlob(canvas, "image/webp", quality)
  // Browsers without a WebP encoder quietly hand back PNG.
  return webp.type === "image/webp"
    ? webp
    : toBlob(canvas, "image/jpeg", quality)
}

function draw(
  source: CanvasImageSource,
  from: { x: number; y: number; width: number; height: number },
  size: Size,
) {
  const canvas = makeCanvas(size)
  const context = canvas.getContext("2d") as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null
  if (!context) throw new Error("canvas")
  // JPEG has no transparency: put transparent PNGs on white, not black.
  context.fillStyle = "#fff"
  context.fillRect(0, 0, size.width, size.height)
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = "high"
  context.drawImage(
    source,
    from.x,
    from.y,
    from.width,
    from.height,
    0,
    0,
    size.width,
    size.height,
  )
  return canvas
}

/** Throws if the browser can't read the file as an image (e.g. HEIC on Android). */
export async function prepareImage(
  file: Blob,
  kind: ImageKind,
): Promise<PreparedImage> {
  const spec = IMAGE_SPECS[kind]
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  })
  try {
    let from = { x: 0, y: 0, width: bitmap.width, height: bitmap.height }
    if (kind === "avatar") {
      const square = centerSquare(bitmap)
      from = {
        x: square.x,
        y: square.y,
        width: square.side,
        height: square.side,
      }
    }
    const fullSize = fitWithin(from, spec.full)
    const fullCanvas = draw(bitmap, from, fullSize)
    // The thumbnail is drawn from the resized image: two smaller steps look
    // better than one big one.
    const thumbSize = fitWithin(fullSize, spec.thumb)
    const thumbCanvas = draw(fullCanvas, { x: 0, y: 0, ...fullSize }, thumbSize)
    const [full, thumb] = await Promise.all([
      encode(fullCanvas, spec.quality),
      encode(thumbCanvas, spec.quality),
    ])
    return { full, thumb, ...fullSize }
  } finally {
    bitmap.close()
  }
}

export type UploadResult =
  | { ok: true; data: { id?: number; key: string; url: string } }
  | { ok: false; status: number; problem: string }

/**
 * POSTs to /api/media with upload progress (fetch can't report it yet).
 * Aborting resolves with problem "aborted".
 */
export function uploadImage(
  form: FormData,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<UploadResult> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest()
    if (signal?.aborted) {
      resolve({ ok: false, status: 0, problem: "aborted" })
      return
    }
    signal?.addEventListener("abort", () => xhr.abort(), { once: true })
    xhr.onabort = () => resolve({ ok: false, status: 0, problem: "aborted" })
    xhr.open("POST", "/api/media")
    xhr.responseType = "json"
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total)
    }
    xhr.onload = () => {
      const body = xhr.response as Record<string, unknown> | null
      if (xhr.status >= 200 && xhr.status < 300 && body)
        resolve({ ok: true, data: body as { key: string; url: string } })
      else
        resolve({
          ok: false,
          status: xhr.status,
          problem: String(body?.error ?? "network"),
        })
    }
    xhr.onerror = () => resolve({ ok: false, status: 0, problem: "network" })
    xhr.send(form)
  })
}
