<script lang="ts">
  import { Button, Callout, CalloutContent, Card, CardContent, CardHeader } from "opui-css/svelte"
  import { m } from "#lib/paraglide/messages.js"

  let { data, form } = $props()

  const status = $derived(form?.problem ?? data.status)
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
        <form method="post">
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
