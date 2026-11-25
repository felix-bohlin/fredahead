<script lang="ts">
  import {
    Button,
    Callout,
    CalloutContent,
    Card,
    CardContent,
    Chip,
    Copy,
    Field,
    List,
    ListItem,
  } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { keepFocus, withToast } from "#lib/client/toast.ts"
  import { formatDate } from "#lib/format.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data, form } = $props()
  const canShare = typeof navigator !== "undefined" && "share" in navigator
  // On a phone the share sheet (sms, the group chat) is the way: it goes first.
  const shareFirst = canShare && typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches

  function share(url: string) {
    void navigator.share({ title: m.site_name(), text: m.invite_share(), url }).catch(() => {})
  }
</script>

<svelte:head>
  <title>{m.invites_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <h1>{m.invites_title()}</h1>

  {#if data.secretFor}
    <Callout severity="warning"><CalloutContent><p><strong>{m.invites_dont_invite({ name: data.secretFor })}</strong></p></CalloutContent></Callout>
  {/if}

  <Card as="section" variant="outlined">
    <CardContent>
      <p>{m.invites_lead()}</p>
      {#if data.invitesLeft !== null && data.invitesLeft > 0}
        <p class="fh-muted">{m.invites_left({ count: data.invitesLeft })}</p>
      {/if}
      {#if data.invitesLeft === 0}
        <p><strong>{m.invites_used_up()}</strong></p>
        {#if data.requested || (form && "requested" in form)}
          <p class="fh-muted">{m.invites_requested()}</p>
        {:else}
          <form method="post" action="?/requestMore" use:enhance={withToast(m.invites_requested)}>
            <Button type="submit" variant="filled" color="primary">{m.invites_request_more()}</Button>
          </form>
        {/if}
      {:else}
        <form method="post" action="?/create" class="ui-form fh-composer" use:enhance={keepFocus({ focus: () => document.querySelector<HTMLElement>("#invite-link input") })}>
          <Field for="invite-note" label={m.invites_note()}>
            <input id="invite-note" name="note" maxlength={60} autocomplete="off" />
          </Field>
          <Button type="submit" variant="filled" color="primary">{m.invites_create()}</Button>
        </form>
      {/if}
      {#if form && "link" in form && form.link}
        <p><strong>{m.invites_new()}</strong> · <span class="fh-muted">{m.invites_new_hint()}</span></p>
        <Copy id="invite-link" copiedLabel={m.copied()} failedLabel={m.copy_failed()}>
          <Field for="invite-link-url" hideLabel label={m.invites_new()}>
            <input id="invite-link-url" readonly value={form.link} />
          </Field>
        </Copy>
        <div class="ui-layout-row">
          {#if shareFirst}
            <Button variant="filled" color="primary" onclick={() => share(form.link)}>{m.invites_share()}</Button>
          {/if}
          <Button command="--copy" commandfor="invite-link" variant="outlined">{m.copy()}</Button>
          {#if canShare && !shareFirst}
            <Button variant="outlined" onclick={() => share(form.link)}>{m.invites_share()}</Button>
          {/if}
        </div>
      {/if}
    </CardContent>
  </Card>

  <section class="ui-layout-column" aria-labelledby="your-invites">
    <h2 id="your-invites">{m.invites_yours()}</h2>
    {#if data.invites.length}
    <List bordered>
      {#each data.invites as invite (invite.id)}
        <ListItem
          label={invite.note ?? formatDate(invite.createdAt, getLocale())}
          description={invite.note ? formatDate(invite.createdAt, getLocale()) : undefined}
        >
          {#snippet end()}
            {#if invite.status === "used"}
              <Chip label={m.invites_status_used({ name: invite.usedByName ?? m.former_member() })} />
            {:else if invite.status === "ok"}
              <form method="post" action="?/revoke" use:enhance={withToast(m.invites_revoked)} class="ui-layout-row ui-small">
                <Chip label={m.invites_status_ok()} />
                <input type="hidden" name="id" value={invite.id} />
                <Button type="submit" size="x-small" variant="transparent">{m.invites_revoke()}</Button>
              </form>
            {:else}
              <Chip label={m.invites_status_expired()} />
            {/if}
          {/snippet}
        </ListItem>
      {/each}
    </List>
    {:else}
      <p class="fh-muted">{m.invites_none()}</p>
    {/if}
  </section>
</main>
