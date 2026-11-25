<script lang="ts">
  import { Button, Callout, CalloutContent, Card, CardContent, CardHeader, Field } from "opui-css/svelte"
  import { describedBy } from "#lib/field.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { data, form } = $props()

  // A wrong passphrase keeps the form; any other problem replaces it.
  const wrong = $derived(form?.problem === "passphrase")
  const status = $derived(form?.problem && !wrong ? form.problem : data.status)
</script>

<svelte:head>
  <title>{m.admin_link_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-page">
  <Card as="section" variant="outlined" density="spacious" class="fh-hero">
    <CardHeader><h1>{m.admin_link_title()}</h1></CardHeader>
    <CardContent>
      {#if status === "ok" && data.displayName}
        <p>{m.admin_link_lead({ name: data.displayName })}</p>
        <form method="post" class="ui-form">
          {#if data.needsPassphrase}
            <Field
              for="fh-passphrase"
              label={m.admin_link_passphrase()}
              bottom={wrong ? m.admin_link_passphrase_wrong({ left: form?.triesLeft ?? 0 }) : m.admin_link_passphrase_hint()}
            >
              <input
                id="fh-passphrase"
                name="passphrase"
                type="password"
                autocomplete="current-password"
                required
                aria-invalid={wrong ? "true" : undefined}
                aria-describedby={describedBy("fh-passphrase", { bottom: true })}
              />
            </Field>
          {/if}
          <Button type="submit" variant="filled" color="primary">
            {m.admin_link_button({ name: data.displayName })}
          </Button>
        </form>
      {:else}
        <Callout severity="warning">
          <CalloutContent>
            <p>
              {status === "used"
                ? m.admin_link_used()
                : status === "expired"
                  ? m.admin_link_expired()
                  : m.admin_link_unknown()}
            </p>
          </CalloutContent>
        </Callout>
      {/if}
    </CardContent>
  </Card>
</main>
