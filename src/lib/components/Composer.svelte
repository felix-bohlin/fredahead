<!--
  Writes a timeline post: words (works without JavaScript), and from the
  plus button under the text, up to six photos or a poll. "Foton" shows the
  uploader: photos upload while you write and are attached when you publish.
  "Omröstning" opens a dialog for the options, and the text is the question.
  The dialog's fields are in the form, so closing it keeps the poll; it's
  sent with "Publicera".
-->
<script lang="ts">
  import {
    Avatar,
    Button,
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    Menu,
    Select,
    Textarea,
    TextField,
  } from "opui-css/svelte"
  import { tick, untrack } from "svelte"
  import { enhance } from "$app/forms"
  import { mentionAutocomplete } from "#lib/client/mention-autocomplete.ts"
  import { once } from "#lib/client/once.ts"
  import { confirmToast } from "#lib/client/toast.ts"
  import Icon from "#lib/components/Icon.svelte"
  import PhotoUploader from "#lib/components/PhotoUploader.svelte"
  import { MAX_POST_PHOTOS, POST_MAX } from "#lib/domain/feed.ts"
  import { mediaUrl } from "#lib/domain/images.ts"
  import { POLL_MAX_OPTIONS, POLL_OPTION_MAX } from "#lib/domain/polls.ts"
  import { m } from "#lib/paraglide/messages.js"

  let {
    name,
    me,
    form,
  }: {
    /** First name, for the prompt. */
    name: string
    /** Your avatar beside the prompt. */
    me: { displayName: string; avatarKey: string | null }
    form: { problem?: string; body?: string; options?: string[]; ends?: string } | null | undefined
  } = $props()

  const initials = $derived(
    me.displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join(""),
  )

  const id = $props.id()
  const uid = `fh-composer-${id}`
  const labelId = `${uid}-label`
  const menuId = `${uid}-add`
  const pollId = `${uid}-poll`
  const photosId = `${uid}-photos`

  // The poll's fields, from the last failed submit (so nothing typed is lost),
  // and blank again after a post is published.
  const optionsFromForm = () => Array.from({ length: POLL_MAX_OPTIONS }, (_, i) => form?.options?.[i] ?? "")
  let options = $state(untrack(optionsFromForm))
  let ends = $state(untrack(() => form?.ends ?? "none"))
  $effect(() => {
    options = optionsFromForm()
    ends = form?.ends ?? "none"
  })
  const filled = $derived(options.filter((option) => option.trim()).length)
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
  // Buttons that only work with JavaScript wait for it.
  let hydrated = $state(false)
  $effect(() => {
    hydrated = true
  })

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
  // Problems with the options are shown in the dialog too, which opens again.
  const OPTION_PROBLEMS = new Set(["poll_too_few", "poll_too_long", "poll_duplicate"])
  const optionProblem = $derived(form?.problem && OPTION_PROBLEMS.has(form.problem) ? problem : undefined)

  const pollDialog = () => document.getElementById(pollId) as HTMLDialogElement | null
  $effect(() => {
    if (optionProblem) pollDialog()?.showModal()
  })

  // Opening a modal doesn't always close the menu it was opened from.
  function closeMenu() {
    document.getElementById(menuId)?.hidePopover()
  }

  // Shows the uploader (if it isn't already) and moves focus to its file
  // picker. The menu is closed first, since closing it puts focus back on the
  // plus button.
  async function addPhotos() {
    closeMenu()
    showPhotos = true
    await tick()
    document.getElementById(photosId)?.querySelector<HTMLInputElement>('input[type="file"]')?.focus()
  }

  // Enter in an option would publish the post; go to the next field instead,
  // and close the dialog after the last one.
  function nextOnEnter(event: KeyboardEvent) {
    const field = event.target
    if (event.key !== "Enter" || !(field instanceof HTMLInputElement) || field.name !== "option") return
    event.preventDefault()
    const fields = [...(pollDialog()?.querySelectorAll<HTMLInputElement>('input[name="option"]') ?? [])]
    const next = fields[fields.indexOf(field) + 1]
    if (next) next.focus()
    else pollDialog()?.close()
  }

  function removePoll() {
    options = options.map(() => "")
    ends = "none"
    pollDialog()?.close()
  }
</script>

<form
  method="post"
  action="?/post"
  class="ui-form fh-composer fh-composer-card"
  use:enhance={once(() =>
    async ({ result, update, formElement }) => {
      await update()
      if (result.type === "success") {
        uploader?.reset()
        showPhotos = false
        confirmToast(m.post_published())
      }
      // Back in the text field (SvelteKit leaves focus on <body>), so the
      // next post, or the error, is right where the keyboard is. Not when
      // the poll editor opened again to show what's wrong.
      await tick()
      if (!pollDialog()?.open) formElement.querySelector("textarea")?.focus()
    })}
>
  <!-- Named by the label text only, not by the buttons in the bottom bar. -->
  <Textarea
    name="body"
    maxlength={POST_MAX}
    value={form?.body ?? ""}
    error={!!problem && !optionProblem}
    endText={problem}
    aria-labelledby={labelId}
    {@attach mentionAutocomplete()}
  >
    <!-- The avatar is decoration: the field's name is the label text alone. -->
    {#snippet label()}
      <span class="fh-composer-prompt">
        {#if me.avatarKey}
          <Avatar size="small" src={mediaUrl("avatar", me.avatarKey, "t")} alt="" aria-hidden="true" />
        {:else}
          <Avatar size="small" aria-hidden="true">{initials}</Avatar>
        {/if}
        <span id={labelId}>{m.composer_label({ name })}</span>
      </span>
    {/snippet}
    {#snippet bottom()}
      <Button
        type="button"
        size="small"
        variant="transparent"
        round
        command="toggle-popover"
        commandfor={menuId}
        aria-label={m.composer_add()}
        title={m.composer_add()}
      >
        <Icon name="add" />
      </Button>
      {#if filled > 0}
        <Button type="button" size="x-small" variant="tonal" command="show-modal" commandfor={pollId}>
          📊 {m.poll_attached({ count: filled })}
        </Button>
      {/if}
    {/snippet}
  </Textarea>
  <Menu
    id={menuId}
    aria-label={m.composer_add()}
    items={[
      // Photos need JavaScript (they're resized and uploaded in the browser).
      // The item stays once the uploader is shown: the menu reuses its button,
      // so removing it mid-click would run the next item's command.
      ...(hydrated ? [{ label: `📷 ${m.composer_photos()}`, keepOpen: true, onclick: addPhotos }] : []),
      { label: `📊 ${m.poll_add()}`, command: "show-modal", commandfor: pollId, onclick: closeMenu },
    ]}
  />

  <Dialog id={pollId} class="fh-poll-dialog" closedby="any" onkeydown={nextOnEnter}>
    <DialogHeader closeLabel={m.close()}>
      <DialogTitle>📊 {m.poll_make()}</DialogTitle>
    </DialogHeader>
    <DialogContent class="ui-layout-column">
      {#if optionProblem}
        <p class="fh-error" role="alert">{optionProblem}</p>
      {/if}
      <p class="fh-muted">{m.poll_make_hint({ max: POLL_MAX_OPTIONS })}</p>
      {#each options, i (i)}
        <TextField
          label={m.poll_option_label({ n: i + 1 })}
          name="option"
          maxlength={POLL_OPTION_MAX}
          autocomplete="off"
          bind:value={options[i]}
        />
      {/each}
      <Select label={m.poll_ends_label()} name="ends" items={durations} bind:value={ends} />
    </DialogContent>
    <DialogFooter>
      {#if hydrated && filled > 0}
        <Button type="button" variant="transparent" color="critical" onclick={removePoll}>{m.poll_remove()}</Button>
      {/if}
      <Button type="button" variant="filled" color="primary" command="close" commandfor={pollId}>{m.poll_done()}</Button>
    </DialogFooter>
  </Dialog>

  <input type="hidden" name="photoIds" value={photoIds.join(",")} />
  {#if showPhotos}
    <div id={photosId}>
      <PhotoUploader
        bind:this={uploader}
        bind:uploaded={photoIds}
        bind:busy
        fields={{ purpose: "post" }}
        max={MAX_POST_PHOTOS}
        refresh={false}
        description={m.composer_photos_hint()}
      />
    </div>
  {/if}
  <div class="ui-layout-row fh-composer-actions">
    <!-- Always present, so the change is announced. -->
    <span class="fh-muted" role="status">{busy ? m.composer_wait() : ""}</span>
    <Button type="submit" variant="filled" color="primary" disabled={busy}>{m.composer_post()}</Button>
  </div>
</form>
