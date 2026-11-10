<script lang="ts">
  import {
    Button,
    Callout,
    CalloutContent,
    Card,
    CardContent,
    CardHeader,
    Copy,
    FieldDescription,
    FieldGroup,
    FieldLegend,
    Fieldset,
    Select,
    TextField,
  } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { once } from "#lib/client/once.ts"
  import { page } from "$app/state"
  import { confirmToast, withToast } from "#lib/client/toast.ts"
  import AvatarUploader from "#lib/components/AvatarUploader.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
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
          <TextField label={m.admin_bp_name()} name="displayName" value={data.bp?.displayName ?? ""} maxlength={40} required />
          <TextField
            label={m.admin_bp_username()}
            name="username"
            value={data.bp?.username ?? ""}
            maxlength={20}
            autocapitalize="none"
            spellcheck="false"
            required
            error={!!form?.problem}
            endText={form?.problem ? problems[form.problem]?.() : m.invite_username_hint()}
          />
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
        <TextField
          label={m.admin_reveal_date()}
          name="revealDate"
          type="date"
          value={data.revealDate ?? ""}
          error={revealProblem === "bad_date"}
          endText={revealProblem === "bad_date" ? m.problem_bad_date() : m.admin_reveal_date_hint()}
        />
        <Fieldset>
          <FieldLegend>{m.admin_reveal_birthday()}</FieldLegend>
          <FieldDescription>{revealProblem === "birthday" ? m.problem_birthday() : m.admin_reveal_birthday_hint()}</FieldDescription>
          <FieldGroup orientation="horizontal">
            <Select label={m.edit_birthday_day()} name="birthdayDay" items={days} value={String(data.bp.birthdayDay ?? "")} error={revealProblem === "birthday"} />
            <Select label={m.edit_birthday_month()} name="birthdayMonth" items={months} value={String(data.bp.birthdayMonth ?? "")} error={revealProblem === "birthday"} />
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
          <TextField label={m.admin_card_link()} value={claimUrl} readonly />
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
