<!--
  Writes a timeline post: words (works without JavaScript) and up to six
  photos, uploaded while you write and attached when you publish.
-->
<script lang="ts">
  import { Button, Textarea } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { mentionAutocomplete } from "#lib/client/mention-autocomplete.ts"
  import { confirmToast } from "#lib/client/toast.ts"
  import PhotoUploader from "#lib/components/PhotoUploader.svelte"
  import { MAX_POST_PHOTOS, POST_MAX } from "#lib/domain/feed.ts"
  import { m } from "#lib/paraglide/messages.js"

  let {
    name,
    form,
  }: {
    name: string
    form: { problem?: string; body?: string } | null | undefined
  } = $props()

  let showPhotos = $state(false)
  let photoIds = $state<number[]>([])
  let busy = $state(false)
  let uploader = $state<{ reset: () => void }>()

  const problems: Record<string, () => string> = {
    empty: m.post_problem_empty,
    too_long: m.post_problem_too_long,
    photos: m.post_problem_photos,
    too_many_photos: m.post_problem_too_many_photos,
  }
  const problem = $derived(form?.problem ? problems[form.problem]?.() : undefined)
</script>

<form
  method="post"
  action="?/post"
  class="ui-form fh-composer"
  use:enhance={() =>
    async ({ result, update }) => {
      await update()
      if (result.type === "success") {
        uploader?.reset()
        showPhotos = false
        confirmToast(m.post_published())
      }
    }}
>
  <Textarea
    label={m.composer_label({ name })}
    name="body"
    maxlength={POST_MAX}
    value={form?.body ?? ""}
    error={!!problem}
    endText={problem}
    {@attach mentionAutocomplete()}
  />
  <input type="hidden" name="photoIds" value={photoIds.join(",")} />
  {#if showPhotos}
    <PhotoUploader
      bind:this={uploader}
      bind:uploaded={photoIds}
      bind:busy
      fields={{ purpose: "post" }}
      max={MAX_POST_PHOTOS}
      refresh={false}
      description={m.composer_photos_hint()}
    />
  {/if}
  <div class="ui-layout-row fh-composer-actions">
    {#if !showPhotos}
      <Button type="button" variant="outlined" onclick={() => (showPhotos = true)}>📷 {m.composer_add_photos()}</Button>
    {/if}
    {#if busy}<span class="fh-muted" role="status">{m.composer_wait()}</span>{/if}
    <Button type="submit" variant="filled" color="primary" disabled={busy}>{m.composer_post()}</Button>
  </div>
</form>
