<script lang="ts">
  import {
    Button,
    Callout,
    CalloutContent,
    FieldDescription,
    FieldGroup,
    FieldLegend,
    Fieldset,
    Select,
    Textarea,
    TextField,
  } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import AvatarUploader from "#lib/components/AvatarUploader.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data, form } = $props()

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
</script>

<svelte:head>
  <title>{m.edit_profile_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <h1>{m.edit_profile_title()}</h1>
  {#if form?.saved}
    <Callout severity="success"><CalloutContent><p role="status">{m.edit_saved()}</p></CalloutContent></Callout>
  {/if}
  <section class="ui-layout-column" aria-labelledby="avatar-title">
    <h2 id="avatar-title">{m.avatar_title()}</h2>
    <div class="ui-layout-row">
      <UserAvatar name={data.me.displayName} size="large" avatarKey={data.me.avatarKey} />
      {#if data.me.avatarKey}
        <form method="post" action="?/removeAvatar" use:enhance>
          <Button type="submit" size="small" variant="outlined">{m.avatar_remove()}</Button>
        </form>
      {/if}
    </div>
    <AvatarUploader />
  </section>

  <form method="post" action="?/save" class="ui-form" use:enhance={() => async ({ update }) => update({ reset: false })}>
    <TextField
      label={m.edit_display_name()}
      name="displayName"
      value={data.me.displayName}
      maxlength={40}
      required
      error={form?.problem === "name"}
    />
    <Textarea
      label={m.edit_presentation()}
      endText={m.edit_presentation_hint()}
      name="presentation"
      value={data.me.presentation ?? ""}
      maxlength={1000}
      characterCount
      characterCountLabel={m.characters_left({ count: "{count}" })}
      error={form?.problem === "presentation"}
    />
    <Fieldset>
      <FieldLegend>{m.edit_birthday()}</FieldLegend>
      <FieldDescription>{m.edit_birthday_hint()}</FieldDescription>
      <FieldGroup orientation="horizontal">
        <Select label={m.edit_birthday_day()} name="birthdayDay" items={days} value={String(data.me.birthdayDay ?? "")} error={form?.problem === "birthday"} />
        <Select label={m.edit_birthday_month()} name="birthdayMonth" items={months} value={String(data.me.birthdayMonth ?? "")} error={form?.problem === "birthday"} />
      </FieldGroup>
    </Fieldset>
    <div class="ui-layout-row">
      <Button type="submit" variant="filled" color="primary">{m.edit_save()}</Button>
      <Button href="/u/{data.me.username}" variant="outlined">{m.nav_profile()}</Button>
    </div>
  </form>
</main>
