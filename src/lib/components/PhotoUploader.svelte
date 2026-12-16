<!--
  Picks photos for a post, resizes them in the browser and uploads them two
  at a time. Keeps uploaded photos listed and exposes their ids through
  `uploaded`, and `busy` while anything is still on its way.
-->
<script lang="ts">
  import { onDestroy } from "svelte"
  import { FileUpload, toast, type FileUploadItem, type RejectedFile } from "opui-css/svelte"
  import { prepareImage, uploadImage } from "#lib/client/images.ts"
  import { MAX_POST_PHOTOS } from "#lib/domain/feed.ts"
  import { m } from "#lib/paraglide/messages.js"

  let {
    max = MAX_POST_PHOTOS,
    description = m.upload_drop(),
    uploaded = $bindable([]),
    busy = $bindable(false),
  }: {
    max?: number
    description?: string
    uploaded?: number[]
    busy?: boolean
  } = $props()

  type Entry = FileUploadItem & {
    file: File
    started: boolean
    photoId?: number
    /** Cancels the upload when the photo is removed mid-way. */
    abort?: AbortController
  }
  let entries = $state<Entry[]>([])
  let running = 0
  let counter = 0

  $effect(() => {
    busy = entries.some((entry) => entry.state === "queued" || entry.state === "uploading")
  })

  // One polite announcement for failures, not an alert per row.
  const failures = $derived(entries.filter((entry) => entry.state === "error").length)
  // ...and one when a batch is through, so nobody has to go looking.
  let finished = $state("")
  const status = $derived(failures ? m.upload_failed_count({ count: failures }) : finished)

  /** Uploaded ids in the order they're listed (not the order they finished). */
  function syncUploaded() {
    uploaded = entries.flatMap((entry) => (entry.state === "complete" && entry.photoId ? [entry.photoId] : []))
  }

  const removed = (entry: Entry) => !entries.includes(entry)
  // Same name and size: the same photo picked again (lastModified isn't
  // reliable: some pickers hand over a fresh copy each time).
  const sameFile = (a: File, b: File) => a.name === b.name && a.size === b.size

  function problemText(problem: string) {
    if (problem === "type") return m.upload_unreadable()
    if (problem === "size" || problem === "dimensions") return m.upload_too_big()
    if (problem === "not_allowed") return m.upload_not_allowed()
    if (problem === "daily_limit") return m.upload_daily_limit()
    if (problem === "member_full") return m.upload_member_full()
    if (problem === "site_full") return m.upload_site_full()
    return m.upload_failed()
  }

  async function process(entry: Entry) {
    let prepared
    try {
      prepared = await prepareImage(entry.file, "photo")
    } catch {
      entry.state = "error"
      entry.description = m.upload_unreadable()
      return
    }
    // Removed while it was being made smaller: don't upload it.
    if (removed(entry)) return
    entry.preview = URL.createObjectURL(prepared.thumb)
    entry.state = "uploading"
    entry.progress = 0
    const form = new FormData()
    form.set("kind", "photo")
    form.set("purpose", "post")
    form.set("full", prepared.full, "full")
    form.set("thumb", prepared.thumb, "thumb")
    entry.abort = new AbortController()
    const result = await uploadImage(form, (fraction) => (entry.progress = fraction), entry.abort.signal)
    // Removed while uploading: don't use it.
    if (removed(entry)) return
    if (!result.ok) {
      entry.state = "error"
      entry.description = problemText(result.problem)
      return
    }
    entry.state = "complete"
    entry.photoId = result.data.id
    entry.description = undefined
    syncUploaded()
  }

  function forget(entry: Entry) {
    if (entry.preview) URL.revokeObjectURL(entry.preview)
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
        if (running === 0 && entries.every((entry) => entry.started)) {
          const done = entries.filter((entry) => entry.state === "complete").length
          if (done) finished = m.upload_done_count({ count: done })
        }
      })
    }
  }

  /**
   * `values` are the ones FileUpload's `add` gave the files, so its input
   * keeps the listed files. Photos shared from another app make their own.
   */
  function select(files: File[], values: string[] = []) {
    finished = ""
    const kept = entries.filter((entry) => entry.state !== "error")
    const picked = files.map((file, i) => ({ file, value: values[i] ?? `f${++counter}` }))
    // The same photo picked twice is added once.
    const fresh = picked.filter(
      ({ file }, i) =>
        !kept.some((entry) => sameFile(entry.file, file)) && picked.findIndex((other) => sameFile(other.file, file)) === i,
    )
    const room = Math.max(0, max - kept.length)
    for (const { file, value } of fresh.slice(0, room)) {
      entries.push({ value, label: file.name, state: "queued", file, started: false })
    }
    // Say so when some didn't fit, instead of dropping them quietly.
    if (fresh.length > room) toast.warning(m.upload_too_many({ max, count: fresh.length - room }))
    pump()
  }

  // The picker only offers pictures, but a drop takes anything: say what stayed out.
  function reject(rejected: RejectedFile[]) {
    const names = rejected.filter((entry) => entry.reason === "accept").map((entry) => entry.file.name)
    if (names.length) toast.warning(m.upload_not_photos({ names: names.join(", ") }))
  }

  function remove(value: string) {
    const entry = entries.find((e) => e.value === value)
    if (!entry) return
    // A queued file that hasn't started is simply skipped; one on its way is cancelled.
    entry.started = true
    entry.abort?.abort()
    forget(entry)
    entries = entries.filter((e) => e.value !== value)
    syncUploaded()
  }

  /** Adds photos from elsewhere (shared from another app), as if picked. */
  export function add(files: File[]) {
    select(files)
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
  removeLabel={m.upload_remove({ name: "{label}" })}
  {status}
  progressLabel={m.upload_progress({ name: "{label}" })}
  onadd={(event) => select(event.detail.files, event.detail.values)}
  onreject={(event) => reject(event.detail.rejected)}
  onremove={(event) => remove(event.detail.value)}
/>
