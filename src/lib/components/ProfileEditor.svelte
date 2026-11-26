<!--
  Your profile, edited in place on your profile page: picture, name,
  presentation and birthday. Saving or cancelling goes back to the profile as
  it was shown. Without JavaScript it's the same form, opened by ?edit.
-->
<script lang="ts">
  import { Button, CharacterCount, Field, FieldDescription, FieldGroup, FieldLegend, Fieldset, SelectButton } from "opui-css/svelte"
  import { tick, untrack } from "svelte"
  import { enhance } from "$app/forms"
  import { goto, invalidateAll } from "$app/navigation"
  import { mentionAutocomplete } from "#lib/client/mention-autocomplete.ts"
  import { once } from "#lib/client/once.ts"
  import { focusFirstInvalid } from "#lib/client/focus.ts"
  import { confirmToast } from "#lib/client/toast.ts"
  import AvatarUploader from "#lib/components/AvatarUploader.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { describedBy } from "#lib/field.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let {
    profile,
    failed,
    onclose,
  }: {
    profile: {
      username: string
      displayName: string
      presentation: string | null
      birthdayDay: number | null
      birthdayMonth: number | null
      avatarKey: string | null
    }
    /** What the server said was wrong, and what was typed (no JavaScript). */
    failed?: { problem: string; displayName?: string; presentation?: string } | null
    /** Called after saving or cancelling, once the page shows the profile again. */
    onclose: () => void
  } = $props()

  // With JavaScript the problem lives here; without, it comes from the server.
  let problem = $state<string | null>(null)
  const shown = $derived(problem ?? failed?.problem ?? null)

  const uid = $props.id()
  const nameId = `${uid}-name`
  const presentationId = `${uid}-presentation`
  const dayId = `${uid}-day`
  const monthId = `${uid}-month`
  const birthdayHintId = `${uid}-birthday-hint`
  const birthdayDay = $derived(String(profile.birthdayDay ?? ""))
  const birthdayMonth = $derived(String(profile.birthdayMonth ?? ""))

  const none = { value: "", label: m.edit_birthday_none() }
  const days = [none, ...Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))]
  const months = $derived([
    none,
    ...Array.from({ length: 12 }, (_, i) => ({
      value: String(i + 1),
      label: new Intl.DateTimeFormat(getLocale() === "sv" ? "sv-SE" : "en-GB", { month: "long", timeZone: "UTC" }).format(
        Date.UTC(2000, i, 1),
      ),
    })),
  ])

  const profileHref = $derived(`/u/${profile.username}`)

  /** Back to the profile: drop ?edit from the address (if it's there) without a jump. */
  async function close(event?: Event, saved = false) {
    event?.preventDefault()
    if (location.search) await goto(profileHref, { replace: true, reset: false })
    else if (saved) await invalidateAll()
    onclose()
  }
  // Bound so the server renders it and text typed before hydration stays;
  // defaultValue is where a form reset goes back to.
  let presentationText = $state(untrack(() => failed?.presentation ?? profile.presentation ?? ""))
</script>

<div class="ui-layout-column fh-profile-editor">
  <h1>{m.edit_profile_title()}</h1>

  <section class="ui-layout-column" aria-labelledby="avatar-title">
    <h2 id="avatar-title">{m.avatar_title()}</h2>
    <div class="ui-layout-row">
      <UserAvatar name={profile.displayName} size="large" avatarKey={profile.avatarKey} />
      {#if profile.avatarKey}
        <form
          method="post"
          action="?/removeAvatar"
          use:enhance={once(() => async ({ result }) => {
            // The server sends you back to the editor; with JavaScript, stay put.
            if (result.type === "redirect" || result.type === "success") {
              await invalidateAll()
              confirmToast(m.avatar_removed())
            }
          })}
        >
          <Button type="submit" size="small" variant="outlined">{m.avatar_remove()}</Button>
        </form>
      {/if}
    </div>
    <AvatarUploader />
  </section>

  <form
    method="post"
    action="?/profile"
    class="ui-form"
    use:enhance={once(({ formElement }) => async ({ result }) => {
      if (result.type === "redirect" || result.type === "success") {
        problem = null
        await close(undefined, true)
        confirmToast(m.edit_saved())
        return
      }
      problem = result.type === "failure" ? String(result.data?.profileProblem ?? "name") : "name"
      await tick()
      focusFirstInvalid(formElement)
    })}
  >
    <Field for={nameId} label={m.edit_display_name()} endText={shown === "name" ? m.problem_bad_name() : undefined}>
      <input
        id={nameId}
        name="displayName"
        defaultValue={failed?.displayName ?? profile.displayName}
        maxlength={40}
        required
        aria-invalid={shown === "name" ? "true" : undefined}
        aria-describedby={describedBy(nameId, { "end-text": shown === "name" })}
      />
    </Field>
    <Field for={presentationId} label={m.edit_presentation()}>
      <textarea
        id={presentationId}
        name="presentation"
        bind:value={presentationText}
        defaultValue={failed?.presentation ?? profile.presentation ?? ""}
        maxlength={1000}
        aria-invalid={shown === "presentation" ? "true" : undefined}
        aria-describedby={describedBy(presentationId, { "end-text": true })}
        {@attach mentionAutocomplete()}
      ></textarea>
      {#snippet endText()}
        {m.edit_presentation_hint()}<CharacterCount label={m.characters_left({ count: "{count}" })} />
      {/snippet}
    </Field>
    <Fieldset>
      <FieldLegend>{m.edit_birthday()}</FieldLegend>
      <FieldDescription id={birthdayHintId}>{shown === "birthday" ? m.problem_birthday() : m.edit_birthday_hint()}</FieldDescription>
      <FieldGroup orientation="horizontal">
        <Field for={dayId} label={m.edit_birthday_day()}>
          <select id={dayId} name="birthdayDay" aria-invalid={shown === "birthday" ? "true" : undefined} aria-describedby={birthdayHintId}>
            <SelectButton />
            {#each days as day (day.value)}
              <option value={day.value} selected={day.value === birthdayDay}>{day.label}</option>
            {/each}
          </select>
        </Field>
        <Field for={monthId} label={m.edit_birthday_month()}>
          <select id={monthId} name="birthdayMonth" aria-invalid={shown === "birthday" ? "true" : undefined} aria-describedby={birthdayHintId}>
            <SelectButton />
            {#each months as month (month.value)}
              <option value={month.value} selected={month.value === birthdayMonth}>{month.label}</option>
            {/each}
          </select>
        </Field>
      </FieldGroup>
    </Fieldset>
    <div class="ui-layout-row fh-composer-actions">
      <Button href={profileHref} variant="outlined" onclick={close}>{m.cancel()}</Button>
      <Button type="submit" variant="filled" color="primary">{m.edit_save()}</Button>
    </div>
  </form>
</div>
