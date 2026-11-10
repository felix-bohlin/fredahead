<!-- Friendly errors in the app's language (inside the shell when logged in). -->
<script lang="ts">
  import { Button, Card, CardActions, CardContent, CardHeader } from "opui-css/svelte"
  import { page } from "$app/state"
  import { m } from "#lib/paraglide/messages.js"

  const status = $derived(page.status)
  const title = $derived(status === 404 ? m.error_404() : status === 403 ? m.error_403() : m.error_other())
  const lead = $derived(
    status === 404 ? m.error_404_lead() : status === 403 ? m.error_403_lead() : m.error_other_lead(),
  )
</script>

<svelte:head>
  <title>{title} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <Card as="section" variant="outlined" density="spacious">
    <CardHeader>
      <p class="fh-error-code" aria-hidden="true">{status}</p>
      <h1>{title}</h1>
    </CardHeader>
    <CardContent><p>{lead}</p></CardContent>
    <CardActions>
      <Button href="/" variant="filled" color="primary">{m.error_home()}</Button>
    </CardActions>
  </Card>
</main>
