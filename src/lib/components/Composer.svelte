<!--
  Writes a timeline post: words (works without JavaScript) and up to six
  photos, uploaded while you write and attached when you publish. Or a poll:
  fill in options under "Gör en omröstning" and the text is the question.
-->
<script lang="ts">
  import { Button, Select, Textarea, TextField } from "opui-css/svelte"
  import { tick, untrack } from "svelte"
  import { enhance } from "$app/forms"
  import { mentionAutocomplete } from "#lib/client/mention-autocomplete.ts"
  import { confirmToast } from "#lib/client/toast.ts"
  import PhotoUploader from "#lib/components/PhotoUploader.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { MAX_POST_PHOTOS, POST_MAX } from "#lib/domain/feed.ts"
  import { POLL_MAX_OPTIONS, POLL_OPTION_MAX } from "#lib/domain/polls.ts"
  import { m } from "#lib/paraglide/messages.js"

  let {
    name,
    me,
    form,
  }: {
    /** First name, for the prompt. */
    name: string
    me: { displayName: string; avatarKey: string | null }
    form: { problem?: string; body?: string; options?: string[] } | null | undefined
  } = $props()

  // Open again after a failed poll, so the options are still there
  // (server-rendered without JavaScript, and after an enhanced submit).
  const hasOptions = () => Boolean(form?.options?.some((option) => option.trim()))
  let pollOpen = $state(untrack(hasOptions))
  $effect(() => {
    if (hasOptions()) pollOpen = true
  })
  const durations = [
    { label: m.poll_ends_never(), value: "none" },
    { label: m.poll_ends_1d(), value: "1d" },
    { label: m.poll_ends_3d(), value: "3d" },
    { label: m.poll_ends_7d(), value: "7d" },
  ]

  let showPhotos = $state(false)
  let photoIds = $state<number[]>([])
  let busy = $state(false)
  let uploader = $state<{ reset: () => void }>()

  const problems: Record<string, () => string> = {
    empty: m.post_problem_empty,
    too_long: m.post_problem_too_long,
    photos: m.post_problem_photos,
    too_many_photos: m.post_problem_too_many_photos,
    poll_question: m.poll_problem_question,
    poll_too_few: m.poll_problem_too_few,
    poll_too_long: m.poll_problem_too_long,
    poll_duplicate: m.poll_problem_duplicate,
    poll_photos: m.poll_problem_photos,
  }
  const problem = $derived(form?.problem ? problems[form.problem]?.() : undefined)

  // The button goes away when the uploader shows: focus its file picker.
  let composer = $state<HTMLFormElement>()
  async function showUploader() {
    showPhotos = true
    await tick()
    composer?.querySelector<HTMLInputElement>('input[type="file"]')?.focus()
  }
</script>

<form
  method="post"
  action="?/post"
  class="ui-form fh-composer fh-composer-card"
  bind:this={composer}
  use:enhance={() =>
    async ({ result, update, formElement }) => {
      await update()
      if (result.type === "success") {
        uploader?.reset()
        showPhotos = false
        pollOpen = false
        confirmToast(m.post_published())
      }
      // Back in the text field (SvelteKit leaves focus on <body>), so the
      // next post, or the error, is right where the keyboard is.
      await tick()
      formElement.querySelector("textarea")?.focus()
    }}
>
  <div class="fh-composer-field">
    <UserAvatar name={me.displayName} avatarKey={me.avatarKey} size="small" />
    <!-- The prompt is the placeholder; the same words stay the field's name. -->
    <Textarea
      label={m.composer_label({ name })}
      hideLabel
      placeholder={m.composer_label({ name })}
      name="body"
      maxlength={POST_MAX}
      autoFit
      value={form?.body ?? ""}
      error={!!problem}
      endText={problem}
      {@attach mentionAutocomplete()}
    />
  </div>
  <input type="hidden" name="photoIds" value={photoIds.join(",")} />
  <!-- With JavaScript the poll button in the row below opens this; without
       it, the summary does (fh-poll-builder in app.css). -->
  <details id="fh-poll-builder" class="fh-poll-builder" bind:open={pollOpen}>
    <summary>📊 {m.poll_make()}</summary>
    <p class="fh-muted">{m.poll_make_hint({ max: POLL_MAX_OPTIONS })}</p>
    {#each { length: POLL_MAX_OPTIONS }, i (i)}
      <TextField
        label={m.poll_option_label({ n: i + 1 })}
        name="option"
        maxlength={POLL_OPTION_MAX}
        autocomplete="off"
        value={form?.options?.[i] ?? ""}
      />
    {/each}
    <Select label={m.poll_ends_label()} name="ends" items={durations} value="none" />
  </details>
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
  <div class="fh-composer-actions">
    {#if !showPhotos}
      <Button type="button" size="small" variant="transparent" onclick={showUploader}>📷 {m.composer_photos()}</Button>
    {/if}
    <Button
      type="button"
      size="small"
      variant="transparent"
      class="fh-poll-toggle"
      aria-expanded={pollOpen}
      aria-controls="fh-poll-builder"
      onclick={() => (pollOpen = !pollOpen)}
    >
      📊 {m.poll_make_short()}
    </Button>
    <!-- Always present, so the change is announced. -->
    <span class="fh-muted" role="status">{busy ? m.composer_wait() : ""}</span>
    <Button type="submit" variant="filled" color="primary" disabled={busy}>{m.composer_post()}</Button>
  </div>
</form>
