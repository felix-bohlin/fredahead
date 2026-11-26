<script lang="ts">
  import {
    Button,
    Callout,
    CalloutContent,
    Card,
    CardContent,
    CardHeader,
    Copy,
    Field,
    FieldDescription,
    FieldGroup,
    FieldLegend,
    Fieldset,
    SelectButton,
  } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { once } from "#lib/client/once.ts"
  import { page } from "$app/state"
  import { confirmToast, withToast } from "#lib/client/toast.ts"
  import AvatarUploader from "#lib/components/AvatarUploader.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { describedBy } from "#lib/field.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data, form } = $props()

  const problems: Record<string, () => string> = {
    bad_name: m.problem_bad_name,
    bad_username: m.problem_bad_username,
    reserved_username: m.problem_reserved_username,
    username_taken: m.problem_username_taken,
  }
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
  const revealProblem = $derived(form && "problem" in form ? form.problem : null)
  const claimed = $derived(data.bp && data.bp.status !== "placeholder")
  const claimUrl = $derived(form && "claimToken" in form && form.claimToken ? `${page.url.origin}/claim/${form.claimToken}` : null)
</script>

<svelte:head>
  <title>{m.admin_bp_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <h1>{m.admin_bp_title()}</h1>
  <Card as="section" variant="outlined">
    <CardHeader><p>{m.admin_bp_lead()}</p></CardHeader>
    <CardContent>
      {#if claimed}
        <Callout severity="info"><CalloutContent><p>{m.admin_bp_claimed({ name: data.bp!.displayName })}</p></CalloutContent></Callout>
      {:else}
        <form
          method="post"
          action="?/save"
          class="ui-form"
          use:enhance={once(() =>
            async ({ result, update }) => {
              await update({ reset: false })
              if (result.type === "success")
                confirmToast(result.data?.result === "created" ? m.admin_bp_created() : m.admin_bp_updated())
            })}
        >
          <Field for="bp-name" label={m.admin_bp_name()}>
            <input id="bp-name" name="displayName" defaultValue={data.bp?.displayName ?? ""} maxlength={40} required />
          </Field>
          <Field for="bp-username" label={m.admin_bp_username()} endText={form?.problem ? problems[form.problem]?.() : m.invite_username_hint()}>
            <input
              id="bp-username"
              name="username"
              defaultValue={data.bp?.username ?? ""}
              maxlength={20}
              autocapitalize="none"
              spellcheck="false"
              required
              aria-invalid={form?.problem ? "true" : undefined}
              aria-describedby={describedBy("bp-username", { "end-text": true })}
            />
          </Field>
          <Button type="submit" variant="filled" color="primary">{m.admin_bp_save()}</Button>
        </form>
      {/if}
      {#if data.bp}
        <div class="ui-layout-row">
          <Button href="/u/{data.bp.username}" variant="outlined">{m.admin_bp_open()}</Button>
          <Button href="/u/{data.bp.username}/book" variant="outlined">📖 {m.book_link()}</Button>
        </div>
      {/if}
    </CardContent>
  </Card>
  {#if data.bp && !claimed}
    <section class="ui-layout-column" aria-labelledby="bp-reveal-title">
      <h2 id="bp-reveal-title">🎁 {m.admin_reveal_title()}</h2>
      <p>{m.admin_reveal_lead({ name: data.bp.displayName })}</p>
      <form
        method="post"
        action="?/reveal"
        aria-labelledby="bp-reveal-title"
        class="ui-form"
        use:enhance={once(() =>
          async ({ result, update }) => {
            await update({ reset: false })
            if (result.type === "success") confirmToast(m.admin_reveal_saved())
          })}
      >
        <Field for="bp-reveal-date" label={m.admin_reveal_date()} endText={revealProblem === "bad_date" ? m.problem_bad_date() : m.admin_reveal_date_hint()}>
          <input
            id="bp-reveal-date"
            name="revealDate"
            type="date"
            defaultValue={data.revealDate ?? ""}
            aria-invalid={revealProblem === "bad_date" ? "true" : undefined}
            aria-describedby={describedBy("bp-reveal-date", { "end-text": true })}
          />
        </Field>
        <Fieldset>
          <FieldLegend>{m.admin_reveal_birthday()}</FieldLegend>
          <FieldDescription>{revealProblem === "birthday" ? m.problem_birthday() : m.admin_reveal_birthday_hint()}</FieldDescription>
          <FieldGroup orientation="horizontal">
            <Field for="bp-birthday-day" label={m.edit_birthday_day()}>
              <select id="bp-birthday-day" name="birthdayDay" aria-invalid={revealProblem === "birthday" ? "true" : undefined}>
                <SelectButton />
                {#each days as day (day.value)}
                  <option value={day.value} selected={day.value === String(data.bp.birthdayDay ?? "")}>{day.label}</option>
                {/each}
              </select>
            </Field>
            <Field for="bp-birthday-month" label={m.edit_birthday_month()}>
              <select id="bp-birthday-month" name="birthdayMonth" aria-invalid={revealProblem === "birthday" ? "true" : undefined}>
                <SelectButton />
                {#each months as month (month.value)}
                  <option value={month.value} selected={month.value === String(data.bp.birthdayMonth ?? "")}>{month.label}</option>
                {/each}
              </select>
            </Field>
          </FieldGroup>
        </Fieldset>
        <Button type="submit" variant="filled" color="primary">{m.admin_bp_save()}</Button>
      </form>
    </section>

    <section class="ui-layout-column" aria-labelledby="bp-card-title">
      <h2 id="bp-card-title">🎂 {m.admin_card_title()}</h2>
      <p>{m.admin_card_lead({ name: data.bp.displayName })}</p>
      {#if claimUrl}
        <p>{m.admin_card_created()}</p>
        <Copy id="bp-claim-link" copiedLabel={m.copied()} failedLabel={m.copy_failed()}>
          <Field for="bp-claim-url" label={m.admin_card_link()}>
            <input id="bp-claim-url" value={claimUrl} readonly />
          </Field>
        </Copy>
        <Button href="/admin/bp/card#{form && 'claimToken' in form ? form.claimToken : ''}" target="_blank" variant="filled" color="primary">🖨️ {m.admin_card_print()}</Button>
      {:else}
        {#if data.hasCard}<p class="fh-muted">{m.admin_card_exists()}</p>{/if}
        <form
          method="post"
          action="?/claimLink"
          use:enhance={withToast(m.admin_card_made, {
            reset: false,
            confirm: data.hasCard ? m.admin_card_replace_confirm : undefined,
          })}
        >
          <Button type="submit" variant={data.hasCard ? "outlined" : "filled"} color="primary">
            {data.hasCard ? m.admin_card_replace() : m.admin_card_make()}
          </Button>
        </form>
      {/if}
    </section>

    <section class="ui-layout-column" aria-labelledby="bp-avatar-title">
      <h2 id="bp-avatar-title">{m.avatar_title()}</h2>
      <UserAvatar name={data.bp.displayName} size="large" avatarKey={data.bp.avatarKey} crown />
      <AvatarUploader forUser={data.bp.id} />
    </section>
  {/if}
</main>
