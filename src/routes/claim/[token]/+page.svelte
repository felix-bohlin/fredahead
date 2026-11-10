<script lang="ts">
  import { Button, Callout, CalloutContent, Card, CardContent, CardHeader } from "opui-css/svelte"
  import { page } from "$app/state"
  import { claimWithPasskey } from "#lib/client/passkeys.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { data } = $props()

  let busy = $state(false)
  let problem = $state<string | null>(null)

  async function claim() {
    busy = true
    problem = null
    const result = await claimWithPasskey(page.params.token!)
    if (result.ok) {
      window.location.assign(result.redirect ?? "/reveal")
      return
    }
    busy = false
    if (result.error === "aborted") return
    problem = result.error === "cancelled" ? m.login_cancelled() : result.error === "used" ? m.claim_used() : m.security_add_failed()
  }
</script>

<svelte:head>
  <title>🎂 {m.site_name()}</title>
</svelte:head>

<main class="fh-page">
  <Card as="section" variant="outlined" density="spacious" class="fh-hero fh-claim">
    {#if data.name}
      <CardHeader>
        <p class="fh-claim-cake" aria-hidden="true">🎂</p>
        <h1>{m.claim_title({ name: data.name })}</h1>
        <p>{m.claim_lead()}</p>
      </CardHeader>
      <CardContent>
        <p class="fh-muted">{m.claim_passkey()}</p>
        <Button variant="filled" color="primary" size="large" onclick={claim} disabled={busy} aria-busy={busy}>
          {busy ? m.login_working() : m.claim_button()}
        </Button>
        <noscript><p>{m.js_required()}</p></noscript>
        {#if problem}<p role="alert" class="fh-error">{problem}</p>{/if}
      </CardContent>
    {:else}
      <CardHeader><h1>{m.claim_unknown_title()}</h1></CardHeader>
      <CardContent>
        <Callout severity="warning"><CalloutContent><p>{m.claim_used()}</p></CalloutContent></Callout>
        <Button href="/login" variant="outlined">{m.log_in()}</Button>
      </CardContent>
    {/if}
  </Card>
</main>
