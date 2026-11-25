<script lang="ts">
  import { Button, Callout, CalloutContent, Card, CardContent, CardHeader, Field } from "opui-css/svelte"
  import { untrack } from "svelte"
  import { page } from "$app/state"
  import { signUpWithPasskey } from "#lib/client/passkeys.ts"
  import { suggestUsername } from "#lib/domain/usernames.ts"
  import { describedBy } from "#lib/field.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { data } = $props()

  let displayName = $state("")
  let username = $state("")
  let busy = $state(false)
  let problem = $state<string | null>(null)

  // Suggest a username from the name, but only replace our own suggestion:
  // whatever the person typed stays, even if they typed it before the page
  // had hydrated (when no input event could tell us).
  let lastSuggestion = ""
  $effect(() => {
    const next = displayName.trim() ? suggestUsername(displayName) : ""
    if (untrack(() => username) === lastSuggestion) username = next
    lastSuggestion = next
  })

  const problems: Record<string, () => string> = {
    bad_name: m.problem_bad_name,
    bad_username: m.problem_bad_username,
    reserved_username: m.problem_reserved_username,
    username_taken: m.problem_username_taken,
    used: m.invite_used,
    expired: m.invite_expired,
    unknown: m.invite_unknown,
    cancelled: m.login_cancelled,
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    busy = true
    problem = null
    const result = await signUpWithPasskey({ invite: page.params.token!, displayName, username })
    if (result.ok) {
      window.location.assign(result.redirect ?? "/")
      return
    }
    busy = false
    problem = result.error === "aborted" ? null : (problems[result.error] ?? m.security_add_failed)()
  }
</script>

<svelte:head>
  <title>{m.invite_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-page">
  <Card as="section" variant="outlined" density="spacious" class="fh-hero">
    {#if data.status === "ok"}
      <CardHeader>
        <h1>{m.invite_title()}</h1>
        <p>{m.invite_lead({ name: data.inviterName ?? "" })}</p>
        {#if data.members > 1}<p class="fh-invite-members"><strong>{m.invite_members({ count: data.members })}</strong></p>{/if}
      </CardHeader>
      <CardContent>
        <Callout severity="info"><CalloutContent><p>{m.invite_secret()}</p></CalloutContent></Callout>
        <form class="ui-form" onsubmit={submit}>
          <Field for="invite-name" label={m.invite_name()} endText={m.invite_name_hint()}>
            <input
              id="invite-name"
              name="displayName"
              autocomplete="name"
              maxlength={40}
              required
              aria-describedby={describedBy("invite-name", { "end-text": true })}
              bind:value={displayName}
            />
          </Field>
          <!-- The hint becomes the address it makes, as you type. -->
          <Field for="invite-username" label={m.invite_username()} endText={username.trim() ? `${page.url.host}/u/${username.trim()}` : m.invite_username_hint()}>
            <input
              id="invite-username"
              name="username"
              autocomplete="username"
              autocapitalize="none"
              spellcheck="false"
              pattern={"[a-z][a-z0-9_]{2,19}"}
              maxlength={20}
              required
              aria-invalid={problem === m.problem_username_taken() || problem === m.problem_bad_username() ? "true" : undefined}
              aria-describedby={describedBy("invite-username", { "end-text": true })}
              bind:value={username}
            />
          </Field>
          <!-- One line about passkeys keeps the button in view on a phone; the rest is a tap away. -->
          <div class="fh-muted fh-invite-passkey">
            <p>{m.invite_passkey_short()}</p>
            <details>
              <summary>{m.invite_passkey_what()}</summary>
              <p>{m.invite_passkey_explain()}</p>
            </details>
          </div>
          <Button type="submit" variant="filled" color="primary" disabled={busy} aria-busy={busy}>
            {busy ? m.login_working() : m.invite_create()}
          </Button>
          <noscript><p>{m.js_required()}</p></noscript>
        </form>
        {#if problem}
          <p role="alert" class="fh-error">{problem}</p>
        {/if}
      </CardContent>
    {:else}
      <CardHeader><h1>{m.invite_title()}</h1></CardHeader>
      <CardContent>
        <Callout severity="warning">
          <CalloutContent>
            <p>
              {data.status === "used"
                ? m.invite_used()
                : data.status === "expired"
                  ? m.invite_expired()
                  : m.invite_unknown()}
            </p>
          </CalloutContent>
        </Callout>
      </CardContent>
    {/if}
  </Card>
</main>
