<script lang="ts">
  import { page } from "$app/state"
  import { onMount } from "svelte"
  import { Button, Callout, CalloutContent, Card, CardActions, CardContent, CardHeader, Field } from "opui-css/svelte"
  import {
    browserSupportsWebAuthn,
    browserSupportsWebAuthnAutofill,
    loginWithPasskey,
  } from "#lib/client/passkeys.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { data } = $props()

  let busy = $state(false)
  let message = $state<string | null>(null)
  let unsupported = $state(false)

  function explain(error: string): string | null {
    switch (error) {
      case "aborted":
        return null
      case "cancelled":
        return m.login_cancelled()
      case "unknown_credential":
        return m.login_unknown_passkey()
      default:
        return m.login_failed()
    }
  }

  async function run(autofill: boolean) {
    // aria-disabled (not disabled) keeps focus on the button: ignore repeats here.
    if (!autofill && busy) return
    if (!autofill) busy = true
    message = null
    const result = await loginWithPasskey({ autofill, next: data.next })
    if (result.ok) {
      // A full load so the layout picks up the new session.
      window.location.assign(result.redirect)
      return
    }
    busy = false
    message = explain(result.error)
    // Keep autofill armed after a failed or cancelled attempt.
    if (result.error !== "aborted" && (await browserSupportsWebAuthnAutofill())) void run(true)
  }

  onMount(async () => {
    if (!browserSupportsWebAuthn()) {
      unsupported = true
      return
    }
    // Passkeys offered right in the username field's autofill.
    if (await browserSupportsWebAuthnAutofill()) void run(true)
  })
</script>

<svelte:head>
  <title>{m.login_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-page">
  <Card as="section" variant="outlined" density="spacious" class="fh-hero">
    <CardHeader>
      <h1>{m.login_title()}</h1>
      <p>{m.login_lead()}</p>
    </CardHeader>
    <CardContent>
      {#if page.url.searchParams.has("bye")}
        <Callout severity="success"><CalloutContent><p>{m.account_deleted()}</p></CalloutContent></Callout>
      {/if}
      <noscript><p>{m.js_required()}</p></noscript>
      {#if unsupported}
        <Callout severity="warning"><CalloutContent><p>{m.login_no_webauthn()}</p></CalloutContent></Callout>
      {/if}
      <form class="ui-form fh-tight-form" onsubmit={(e) => { e.preventDefault(); void run(false) }}>
        <Field for="fh-login-username" label={m.login_username()}>
          <input id="fh-login-username" name="username" autocomplete="username webauthn" autocapitalize="none" spellcheck="false" />
        </Field>
        <Button type="submit" variant="filled" color="primary" disabled={unsupported} aria-disabled={busy || undefined} aria-busy={busy}>
          {busy ? m.login_working() : m.login_button()}
        </Button>
      </form>
      <!-- Always present (empty until needed), so the message is announced. -->
      <p role="alert" class="fh-error">{message ?? ""}</p>
    </CardContent>
    <CardActions>
      <div class="ui-layout-column">
        <p class="fh-muted"><strong>{m.login_other_ways()}</strong></p>
        <!-- On a phone, "with your phone" would point at the phone you're holding. -->
        <Button href="/link" variant="outlined"><span class="fh-for-mouse">{m.login_with_phone()}</span><span class="fh-for-touch">{m.login_with_phone_touch()}</span></Button>
        <p class="fh-muted">{m.login_help_admin()}</p>
      </div>
    </CardActions>
  </Card>
</main>
