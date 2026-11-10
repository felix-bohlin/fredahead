<script lang="ts">
  import { Button, Callout, CalloutContent, Card, CardContent, CardHeader, Copy, TextField } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { once } from "#lib/client/once.ts"
  import { page } from "$app/state"
  import { confirmToast, withToast } from "#lib/client/toast.ts"
  import AvatarUploader from "#lib/components/AvatarUploader.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { m } from "#lib/paraglide/messages.js"

  let { data, form } = $props()

  const problems: Record<string, () => string> = {
    bad_name: m.problem_bad_name,
    bad_username: m.problem_bad_username,
    reserved_username: m.problem_reserved_username,
    username_taken: m.problem_username_taken,
  }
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
        <Button href="/u/{data.bp.username}" variant="outlined">{m.admin_bp_open()}</Button>
      {/if}
    </CardContent>
  </Card>
  {#if data.bp && !claimed}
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
