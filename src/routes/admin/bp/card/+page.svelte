<!--
  The printable card for the birthday person. The claim link travels in the
  URL fragment (#token), which never reaches the server or its logs; the QR
  code is drawn here in the browser. Print it (A6) and hand it over on the day.
-->
<script lang="ts">
  import { Button } from "opui-css/svelte"
  import { onMount } from "svelte"
  import { renderSVG } from "uqr"
  import { page } from "$app/state"
  import { m } from "#lib/paraglide/messages.js"

  let { data } = $props()

  let qr = $state<string | null>(null)
  let missing = $state(false)
  onMount(() => {
    const token = location.hash.slice(1)
    if (!/^[\w-]{43}$/.test(token)) {
      missing = true
      return
    }
    qr = renderSVG(`${page.url.origin}/claim/${token}`, { border: 1 })
  })
  const first = $derived(data.name.split(/\s+/)[0])
</script>

<svelte:head>
  <title>{m.admin_card_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <div class="fh-card-tools">
    <p class="fh-muted">{m.admin_card_print_hint()}</p>
    <Button variant="filled" color="primary" onclick={() => window.print()} disabled={!qr}>🖨️ {m.admin_card_print()}</Button>
  </div>
  {#if missing}
    <p role="alert" class="fh-error">{m.admin_card_missing()}</p>
  {/if}

  <article class="fh-birthday-card" aria-label={m.admin_card_title()}>
    <p class="fh-birthday-card-cake" aria-hidden="true">🎂🎈🎉</p>
    <h1>{m.card_greeting({ name: first })}</h1>
    <p>{m.card_text()}</p>
    {#if qr}
      <figure class="fh-qr fh-birthday-card-qr" aria-label={m.card_qr_label()}>{@html qr}</figure>
    {/if}
    <p class="fh-birthday-card-how">{m.card_how()}</p>
    <p class="fh-birthday-card-from">{m.card_from()}</p>
  </article>
</main>
