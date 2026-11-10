<!--
  Picks photos, resizes them in the browser and uploads them two at a time.

  - In an album (`refresh`): reloads the page data when a batch is done, so
    the grid shows the new photos, and keeps only failures listed.
  - In the post composer: keeps uploaded photos listed and exposes their ids
    through `uploaded`, and `busy` while anything is still on its way.
-->
<script lang="ts">
  import { onDestroy } from "svelte"
  import { invalidateAll } from "$app/navigation"
  import FileUpload from "#lib/opui-next/components/FileUpload/FileUpload.svelte"
  import type { FileUploadItem } from "#lib/opui-next/components/FileUpload/types.ts"
  import { prepareImage, uploadImage } from "#lib/client/images.ts"
  import { MAX_PHOTOS_PER_BATCH } from "#lib/domain/images.ts"
  import { m } from "#lib/paraglide/messages.js"

  let {
    fields,
    max = MAX_PHOTOS_PER_BATCH,
    refresh = true,
    description = m.upload_drop(),
    uploaded = $bindable([]),
    busy = $bindable(false),
  }: {
    /** Extra form fields for /api/media, e.g. { albumId } or { purpose: "post" }. */
    fields: Record<string, string>
    max?: number
    refresh?: boolean
    description?: string
    uploaded?: number[]
    busy?: boolean
  } = $props()

  type Entry = FileUploadItem & { file: File; started: boolean; photoId?: number }
  let entries = $state<Entry[]>([])
  let running = 0
  let counter = 0

  $effect(() => {
    busy = entries.some((entry) => entry.state === "queued" || entry.state === "uploading")
  })

  function problemText(problem: string) {
    if (problem === "type") return m.upload_unreadable()
    if (problem === "size" || problem === "dimensions") return m.upload_too_big()
    if (problem === "not_allowed" || problem === "gone") return m.upload_not_allowed()
    return m.upload_failed()
  }

  async function process(entry: Entry) {
    let prepared
    try {
      prepared = await prepareImage(entry.file, "photo")
    } catch {
      entry.state = "error"
      entry.message = m.upload_unreadable()
      return
    }
    entry.preview = URL.createObjectURL(prepared.thumb)
    entry.state = "uploading"
    entry.progress = 0
    const form = new FormData()
    form.set("kind", "photo")
    for (const [name, value] of Object.entries(fields)) form.set(name, value)
    form.set("full", prepared.full, "full")
    form.set("thumb", prepared.thumb, "thumb")
    const result = await uploadImage(form, (fraction) => (entry.progress = fraction))
    if (!result.ok) {
      entry.state = "error"
      entry.message = problemText(result.problem)
      return
    }
    // Removed while uploading: don't use it.
    if (!entries.includes(entry)) return
    entry.state = "done"
    entry.photoId = result.data.id
    if (!refresh) entry.message = undefined
    if (result.data.id) uploaded = [...uploaded, result.data.id]
  }

  function forget(entry: Entry) {
    if (entry.preview) URL.revokeObjectURL(entry.preview)
  }

  async function finish() {
    if (!refresh) return
    await invalidateAll()
    // Uploaded photos now show in the grid; keep only the failures listed.
    for (const entry of entries) if (entry.state === "done") forget(entry)
    entries = entries.filter((entry) => entry.state !== "done")
  }

  function pump() {
    while (running < 2) {
      const next = entries.find((entry) => !entry.started)
      if (!next) break
      next.started = true
      running++
      void process(next).finally(() => {
        running--
        pump()
        if (running === 0 && entries.every((entry) => entry.started)) void finish()
      })
    }
  }

  function onselect(files: File[]) {
    const room = max - entries.filter((entry) => entry.state !== "error").length
    for (const file of files.slice(0, Math.max(0, room))) {
      entries.push({ id: `f${++counter}`, name: file.name, state: "queued", file, started: false })
    }
    pump()
  }

  function onremove(id: string) {
    const entry = entries.find((e) => e.id === id)
    if (!entry || entry.state === "uploading") return
    // A queued file that hasn't started is simply skipped.
    entry.started = true
    if (entry.photoId) uploaded = uploaded.filter((photoId) => photoId !== entry.photoId)
    forget(entry)
    entries = entries.filter((e) => e.id !== id)
  }

  /** Empties the list (after the post was published). */
  export function reset() {
    entries.forEach(forget)
    entries = []
    uploaded = []
  }

  onDestroy(() => entries.forEach(forget))
</script>

<FileUpload
  label={m.upload_choose()}
  {description}
  accept="image/*"
  multiple
  items={entries}
  removeLabel={m.upload_remove({ name: "{name}" })}
  progressLabel={m.upload_progress({ name: "{name}" })}
  {onselect}
  {onremove}
/>
