<!--
  Chooses a profile picture: cropped to a square and resized in the browser,
  then uploaded. `forUser` lets an admin set the birthday person's picture.
-->
<script lang="ts">
  import { invalidateAll } from "$app/navigation"
  import FileUpload from "#lib/opui-next/components/FileUpload/FileUpload.svelte"
  import type { FileUploadItem } from "#lib/opui-next/components/FileUpload/types.ts"
  import { prepareImage, uploadImage } from "#lib/client/images.ts"
  import { confirmToast } from "#lib/client/toast.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { forUser }: { forUser?: number } = $props()

  let item = $state<FileUploadItem | null>(null)

  async function onselect([file]: File[]) {
    if (!file || item?.state === "uploading") return
    if (item?.preview) URL.revokeObjectURL(item.preview)
    item = { id: "avatar", name: file.name, state: "queued" }
    let prepared
    try {
      prepared = await prepareImage(file, "avatar")
    } catch {
      item = { ...item, state: "error", message: m.upload_unreadable() }
      return
    }
    item = { ...item, state: "uploading", progress: 0, preview: URL.createObjectURL(prepared.thumb) }
    const form = new FormData()
    form.set("kind", "avatar")
    if (forUser) form.set("forUser", String(forUser))
    form.set("full", prepared.full, "full")
    form.set("thumb", prepared.thumb, "thumb")
    const result = await uploadImage(form, (fraction) => {
      if (item) item.progress = fraction
    })
    if (!result.ok) {
      item = { ...item, state: "error", message: result.problem === "type" ? m.upload_unreadable() : result.problem === "daily_limit" ? m.upload_daily_limit() : m.upload_failed() }
      return
    }
    await invalidateAll()
    URL.revokeObjectURL(item.preview!)
    item = null
    confirmToast(m.avatar_saved())
  }
</script>

<FileUpload
  label={m.upload_choose_one()}
  description={m.avatar_hint()}
  accept="image/*"
  items={item ? [item] : []}
  progressLabel={m.upload_progress({ name: "{name}" })}
  status={item?.state === "error" ? (item.message ?? "") : ""}
  {onselect}
/>
