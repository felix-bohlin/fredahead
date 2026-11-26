<!--
  Writes a timeline post: words (works without JavaScript), up to six photos
  or a poll. At rest it's one line (your face, the prompt, 📷 and 📊), so the
  feed starts on the first screen of a phone; it opens up while you write
  (CSS only: focus, text, photos or a poll keep it open). 📷 shows the
  uploader: photos upload while you write and are attached when you publish.
  📊 opens a dialog for the options, and the text is the question. The
  dialog's fields are in the form, so closing it keeps the poll; it's sent
  with "Posta". The tab bar's ＋ comes here (#fh-compose) and focuses it.
-->
<script lang="ts">
  import { initials as nameInitials } from "#lib/domain/names.ts"
  import {
    Avatar,
    Button,
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    Field,
    SelectButton,
  } from "opui-css/svelte"
  import { onMount, tick, untrack } from "svelte"
  import { afterNavigate, replaceState } from "$app/navigation"
  import { page } from "$app/state"
  import { enhance } from "$app/forms"
  import { mentionAutocomplete } from "#lib/client/mention-autocomplete.ts"
  import { once } from "#lib/client/once.ts"
  import { takeSharedPhotos } from "#lib/client/share.ts"
  import { confirmToast } from "#lib/client/toast.ts"
  import Icon from "#lib/components/Icon.svelte"
  import PhotoUploader from "#lib/components/PhotoUploader.svelte"
  import { POST_MAX } from "#lib/domain/feed.ts"
  import { mediaUrl } from "#lib/domain/images.ts"
  import { POLL_MAX_OPTIONS, POLL_OPTION_MAX } from "#lib/domain/polls.ts"
  import { describedBy } from "#lib/field.ts"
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

  const initials = $derived(nameInitials(me.displayName))

  const id = $props.id()
  const uid = `fh-composer-${id}`
  const pollId = `${uid}-poll`
  const photosId = `${uid}-photos`
  const bodyId = `${uid}-body`
  const endsId = `${uid}-ends`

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
  let uploader = $state<{ reset: () => void; add: (files: File[]) => void }>()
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

  // Shows the uploader (if it isn't already) and moves focus to its file picker.
  async function addPhotos() {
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

  // The tab bar's ＋ links here: start writing. (On the home page itself the
  // tab bar focuses the field during the tap, so the phone's keyboard opens.)
  let field = $state<HTMLElement>()
  const focusOnHash = () => {
    if (location.hash === "#fh-compose") field?.querySelector("textarea")?.focus()
  }
  onMount(focusOnHash)
  afterNavigate(focusOnHash)

  // Shared from another app (manifest share_target): the words come with
  // the page (so they work without JavaScript too), the photos from the
  // service worker's cache (client/share.ts).
  const sharedText = untrack(() => page.url.searchParams.get("text") ?? "")
  onMount(async () => {
    const shared = page.url.searchParams.has("text") || page.url.searchParams.has("share")
    if (!shared) return
    if (page.url.searchParams.get("share") === "photos") {
      const files = await takeSharedPhotos()
      if (files.length) {
        showPhotos = true
        await tick()
        uploader?.add(files)
      }
    }
    // Once taken, a reload or a published post shouldn't bring it back.
    // (An untouched field follows its default, so keep the words first.)
    const textarea = field?.querySelector("textarea")
    if (textarea) {
      const words = textarea.value
      textarea.defaultValue = ""
      textarea.value = words
    }
    replaceState("/#fh-compose", page.state)
  })

  function removePoll() {
    options = options.map(() => "")
    ends = "none"
    pollDialog()?.close()
  }
  // Bound so the server renders it and text typed before hydration stays;
  // defaultValue is where a form reset goes back to.
  let bodyText = $state(untrack(() => form?.body ?? sharedText))
</script>

<form
  id="fh-compose"
  method="post"
  action="?/post"
  class="ui-form fh-composer fh-composer-card fh-fold"
  data-photos={showPhotos ? "" : undefined}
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
  <div class="fh-composer-row" bind:this={field}>
    <!-- The avatar is decoration: the field is named by the prompt alone. -->
    {#if me.avatarKey}
      <Avatar size="small" src={mediaUrl("avatar", me.avatarKey, "t")} aria-hidden="true" />
    {:else}
      <Avatar size="small" aria-hidden="true">{initials}</Avatar>
    {/if}
    <!-- 📷 and 📊 sit inside the field, in its end part (OPUI sizes buttons
         there and keeps them by the first line). The hidden label names the
         field alone: it's a <label for>, so the buttons stay out of the name.
         Photos need JavaScript (resized and uploaded in the browser); without
         it a <noscript> style in the root layout hides that button. -->
    <Field for={bodyId} label={m.composer_label({ name })} hideLabel endText={problem}>
      <textarea
        id={bodyId}
        name="body"
        maxlength={POST_MAX}
        rows={1}
        bind:value={bodyText}
        defaultValue={form?.body ?? sharedText}
        placeholder={m.composer_label({ name })}
        aria-invalid={problem && !optionProblem ? "true" : undefined}
        aria-describedby={describedBy(bodyId, { "end-text": problem })}
        {@attach mentionAutocomplete()}
      ></textarea>
      {#snippet end()}
        <Button type="button" variant="transparent" round class="fh-compose-photos" aria-label={m.composer_photos()} title={m.composer_photos()} onclick={addPhotos}>
          <Icon name="camera" />
        </Button>
        <Button type="button" variant="transparent" round command="show-modal" commandfor={pollId} aria-label={m.poll_add()} title={m.poll_add()}>
          <Icon name="poll" />
        </Button>
      {/snippet}
    </Field>
  </div>
  {#if filled > 0}
    <Button type="button" size="x-small" variant="tonal" class="fh-poll-chip" command="show-modal" commandfor={pollId}>
      📊 {m.poll_attached({ count: filled })}
    </Button>
  {/if}

  <Dialog id={pollId} class="fh-poll-dialog" closedby="any" onkeydown={nextOnEnter}>
    <DialogHeader closeButton closeLabel={m.close()}>
      <DialogTitle>📊 {m.poll_make()}</DialogTitle>
    </DialogHeader>
    <DialogContent class="ui-layout-column">
      {#if optionProblem}
        <p class="fh-error" role="alert">{optionProblem}</p>
      {/if}
      <p class="fh-muted">{m.poll_make_hint({ max: POLL_MAX_OPTIONS })}</p>
      {#each options, i (i)}
        <Field for="{uid}-option-{i}" label={m.poll_option_label({ n: i + 1 })}>
          <input id="{uid}-option-{i}" name="option" maxlength={POLL_OPTION_MAX} autocomplete="off" bind:value={options[i]} />
        </Field>
      {/each}
      <Field for={endsId} label={m.poll_ends_label()}>
        <select id={endsId} name="ends" bind:value={ends}>
          <SelectButton />
          {#each durations as duration (duration.value)}
            <option value={duration.value}>{duration.label}</option>
          {/each}
        </select>
      </Field>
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
