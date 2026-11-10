<!--
  Picks photos, resizes them in the browser and uploads them two at a time,
  then reloads the page data so the album grid shows them.
-->
<script lang="ts">
  import { onDestroy } from "svelte"
  import { invalidateAll } from "$app/navigation"
  import FileUpload from "#lib/opui-next/components/FileUpload/FileUpload.svelte"
  import type { FileUploadItem } from "#lib/opui-next/components/FileUpload/types.ts"
  import { prepareImage, uploadImage } from "#lib/client/images.ts"
  import { MAX_PHOTOS_PER_BATCH } from "#lib/domain/images.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { albumId }: { albumId: number } = $props()

  type Entry = FileUploadItem & { file: File; started: boolean }
  let entries = $state<Entry[]>([])
  let running = 0
  let counter = 0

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
    form.set("albumId", String(albumId))
    form.set("full", prepared.full, "full")
    form.set("thumb", prepared.thumb, "thumb")
    const result = await uploadImage(form, (fraction) => (entry.progress = fraction))
    if (result.ok) {
      entry.state = "done"
      entry.message = m.upload_done()
    } else {
      entry.state = "error"
      entry.message = problemText(result.problem)
    }
  }

  function forget(entry: Entry) {
    if (entry.preview) URL.revokeObjectURL(entry.preview)
  }

  async function finish() {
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
    for (const file of files.slice(0, MAX_PHOTOS_PER_BATCH)) {
      entries.push({ id: `f${++counter}`, name: file.name, state: "queued", file, started: false })
    }
    pump()
  }

  function onremove(id: string) {
    const entry = entries.find((e) => e.id === id)
    if (!entry || entry.state === "uploading") return
    // A queued file that hasn't started is simply skipped.
    entry.started = true
    forget(entry)
    entries = entries.filter((e) => e.id !== id)
  }

  onDestroy(() => entries.forEach(forget))
</script>

<FileUpload
  label={m.upload_choose()}
  description={m.upload_drop()}
  accept="image/*"
  multiple
  items={entries}
  removeLabel={m.upload_remove({ name: "{name}" })}
  progressLabel={m.upload_progress({ name: "{name}" })}
  {onselect}
  {onremove}
/>
