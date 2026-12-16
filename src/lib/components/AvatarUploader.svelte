<!--
  Chooses a profile picture: cropped to a square and resized in the browser,
  then uploaded. `forUser` lets an admin set the birthday person's picture.
-->
<script lang="ts">
  import { invalidateAll } from "$app/navigation"
  import { FileUpload, toast, type FileUploadItem, type RejectedFile } from "opui-css/svelte"
  import { prepareImage, uploadImage } from "#lib/client/images.ts"
  import { confirmToast } from "#lib/client/toast.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { forUser }: { forUser?: number } = $props()

  let item = $state<FileUploadItem | null>(null)

  // Cancels an upload when its row is removed, or a new picture replaces it.
  let abort: AbortController | undefined

  function clear() {
    abort?.abort()
    abort = undefined
    if (item?.preview) URL.revokeObjectURL(item.preview)
    item = null
  }

  async function select([file]: File[], [value]: string[]) {
    if (!file || !value) return
    clear()
    const current = new AbortController()
    abort = current
    item = { value, label: file.name, state: "queued" }
    let prepared
    try {
      prepared = await prepareImage(file, "avatar")
    } catch {
      if (current.signal.aborted) return
      item = { ...item, state: "error", description: m.upload_unreadable() }
      return
    }
    if (current.signal.aborted) return
    item = { ...item, state: "uploading", progress: 0, preview: URL.createObjectURL(prepared.thumb) }
    const form = new FormData()
    form.set("kind", "avatar")
    if (forUser) form.set("forUser", String(forUser))
    form.set("full", prepared.full, "full")
    form.set("thumb", prepared.thumb, "thumb")
    const result = await uploadImage(
      form,
      (fraction) => {
        if (item) item.progress = fraction
      },
      current.signal,
    )
    if (current.signal.aborted) return
    if (!result.ok) {
      item = { ...item, state: "error", description: result.problem === "type" ? m.upload_unreadable() : result.problem === "daily_limit" ? m.upload_daily_limit() : m.upload_failed() }
      return
    }
    await invalidateAll()
    clear()
    confirmToast(m.avatar_saved())
  }

  // The picker only offers pictures, but a drop takes anything, and several at once.
  function reject(rejected: RejectedFile[]) {
    const names = rejected.filter((entry) => entry.reason === "accept").map((entry) => entry.file.name)
    if (names.length) toast.warning(m.upload_not_photos({ names: names.join(", ") }))
    if (rejected.some((entry) => entry.reason === "multiple")) toast.warning(m.upload_one_only())
  }
</script>

<FileUpload
  label={m.upload_choose_one()}
  description={m.avatar_hint()}
  accept="image/*"
  items={item ? [item] : []}
  progressLabel={m.upload_progress({ name: "{label}" })}
  removeLabel={m.upload_remove({ name: "{label}" })}
  status={item?.state === "error" ? (item.description ?? "") : ""}
  onadd={(event) => select(event.detail.files, event.detail.values)}
  onreject={(event) => reject(event.detail.rejected)}
  onremove={clear}
/>
