<script lang="ts">
  import { confirmToast, withToast } from "#lib/client/toast.ts"
  import {
    Button,
    Callout,
    CalloutContent,
    Card,
    CardContent,
    CardHeader,
    List,
    ListItem,
  } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { invalidateAll } from "$app/navigation"
  import { addPasskey } from "#lib/client/passkeys.ts"
  import { formatDate } from "#lib/format.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data, form } = $props()

  let busy = $state(false)
  // Problems stay inline; confirmations are toasts.
  let note = $state<{ kind: "critical"; text: string } | null>(null)

  $effect(() => {
    if (form?.problem === "last") note = { kind: "critical", text: m.security_last() }
    else if (form && "removed" in form) {
      note = null
      confirmToast(m.security_removed())
    }
  })

  async function add() {
    if (busy) return
    busy = true
    note = null
    const result = await addPasskey()
    busy = false
    if (result.ok) {
      await invalidateAll()
      confirmToast(m.security_added())
    } else if (result.error !== "aborted") {
      note = {
        kind: "critical",
        text: result.error === "cancelled" ? m.login_cancelled() : m.security_add_failed(),
      }
    }
  }
</script>

<svelte:head>
  <title>{m.security_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <h1>{m.security_title()}</h1>

  {#if data.newDevice}
    <Callout severity="info"><CalloutContent><p>{m.security_new_device()}</p></CalloutContent></Callout>
  {/if}
  <!-- Always here, so the message is announced when it appears (a live
       region created together with its text often isn't). -->
  <p class="ui-sr-only" role="status">{note?.text ?? ""}</p>
  {#if note}
    <Callout severity={note.kind}><CalloutContent><p>{note.text}</p></CalloutContent></Callout>
  {/if}

  <Card as="section" variant="outlined">
    <CardHeader>
      <h2>{m.security_passkeys()}</h2>
      <p>{m.security_passkeys_lead()}</p>
    </CardHeader>
    <CardContent>
      <List bordered>
        {#each data.passkeys as passkey (passkey.id)}
          <ListItem
            label={passkey.label ?? "Passkey"}
            description={[
              passkey.synced ? m.security_synced() : null,
              m.security_created({ date: formatDate(passkey.createdAt, getLocale()) }),
              passkey.lastUsedAt
                ? m.security_last_used({ date: formatDate(passkey.lastUsedAt, getLocale()) })
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          >
            {#snippet end()}
              <form method="post" action="?/removePasskey" use:enhance={withToast(m.security_removed)}>
                <input type="hidden" name="id" value={passkey.id} />
                <Button type="submit" size="small" variant="outlined" disabled={data.passkeys.length < 2}>
                  {m.security_remove()}
                </Button>
              </form>
            {/snippet}
          </ListItem>
        {/each}
      </List>
      <Button variant="filled" color="primary" onclick={add} aria-disabled={busy || undefined} aria-busy={busy}>
        {busy ? m.login_working() : m.security_add()}
      </Button>
    </CardContent>
  </Card>

  <Card as="section" variant="outlined">
    <CardHeader><h2>{m.security_sessions()}</h2></CardHeader>
    <CardContent>
      <List bordered>
        {#each data.sessions as session (session.id)}
          <ListItem
            label={session.label ?? m.security_unknown_device()}
            description={[
              session.current ? m.security_this_device() : null,
              formatDate(session.createdAt, getLocale()),
            ]
              .filter(Boolean)
              .join(" · ")}
          >
            {#snippet end()}
              {#if !session.current}
                <form method="post" action="?/endSession" use:enhance={withToast(m.security_session_ended)}>
                  <input type="hidden" name="id" value={session.id} />
                  <Button type="submit" size="small" variant="outlined">{m.security_end_session()}</Button>
                </form>
              {/if}
            {/snippet}
          </ListItem>
        {/each}
      </List>
      {#if data.sessions.length > 1}
        <form method="post" action="?/endOthers" use:enhance={withToast(m.security_others_ended)}>
          <Button type="submit" variant="outlined">{m.security_end_others()}</Button>
        </form>
      {/if}
    </CardContent>
  </Card>
</main>
