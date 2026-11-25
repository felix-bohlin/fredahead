<script lang="ts">
  import { Button, Card, CardContent, CardHeader, Copy, Field, SelectButton } from "opui-css/svelte"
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
        <Field for="admin-links-member" label={m.admin_links_member()}>
          <select id="admin-links-member" name="userId" required>
            <SelectButton />
            {#each items as item (item.value)}
              <option value={item.value}>{item.label}</option>
            {/each}
          </select>
        </Field>
        <Button type="submit" variant="filled" color="primary">{m.admin_links_create()}</Button>
      </form>

      {#if form?.link}
        <p>{m.admin_links_created({ name: form.name })}</p>
        <Copy id="admin-link" copiedLabel={m.copied()} failedLabel={m.copy_failed()}>
          <Field for="admin-link-url" hideLabel label={m.admin_links_created({ name: form.name })}>
            <input id="admin-link-url" readonly value={form.link} />
          </Field>
        </Copy>
        <Button command="--copy" commandfor="admin-link" variant="outlined">{m.copy()}</Button>
      {/if}
    </CardContent>
  </Card>
</main>
