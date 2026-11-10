<script lang="ts">
  import { Button, Card, CardContent, CardHeader, Copy, Select, TextField } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { keepFocus } from "#lib/client/toast.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { data, form } = $props()

  const items = $derived(
    data.members.map((member) => ({
      value: String(member.id),
      label: `${member.displayName} (@${member.username})`,
    })),
  )
</script>

<svelte:head>
  <title>{m.admin_links_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <h1>{m.admin_links_title()}</h1>
  <Card as="section" variant="outlined">
    <CardHeader><p>{m.admin_links_lead()}</p></CardHeader>
    <CardContent>
      <form method="post" class="ui-form" use:enhance={keepFocus({ focus: () => document.querySelector<HTMLElement>("#admin-link input") })}>
        <Select label={m.admin_links_member()} name="userId" {items} required />
        <Button type="submit" variant="filled" color="primary">{m.admin_links_create()}</Button>
      </form>

      {#if form?.link}
        <p>{m.admin_links_created({ name: form.name })}</p>
        <Copy id="admin-link" copiedLabel={m.copied()} failedLabel={m.copy_failed()}>
          <TextField hideLabel label={m.admin_links_created({ name: form.name })} readonly value={form.link} />
        </Copy>
        <Button command="--copy" commandfor="admin-link" variant="outlined">{m.copy()}</Button>
      {/if}
    </CardContent>
  </Card>
</main>
