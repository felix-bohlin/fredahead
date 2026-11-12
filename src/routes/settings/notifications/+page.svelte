<!--
  Notifications on this device (Web Push). The button is a real button,
  set up once the page knows what this browser can do.
-->
<script lang="ts">
  import { Button, Card, CardContent } from "opui-css/svelte"
  import { onMount } from "svelte"
  import { invalidateAll } from "$app/navigation"
  import { disablePush, enablePush, pushState, type PushState } from "#lib/client/push.ts"
  import { confirmToast } from "#lib/client/toast.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { data } = $props()

  let current = $state<PushState | "checking">("checking")
  let busy = $state(false)
  let failed = $state(false)

  onMount(async () => {
    current = await pushState().catch(() => "unsupported" as const)
  })

  async function toggle() {
    if (busy) return
    busy = true
    failed = false
    try {
      current = current === "on" ? await disablePush() : await enablePush()
      if (current === "on") confirmToast(m.push_turned_on())
      else if (current === "off") confirmToast(m.push_turned_off())
      await invalidateAll()
    } catch {
      failed = true
    } finally {
      busy = false
    }
  }

  const status: Record<PushState, () => string> = {
    unsupported: m.push_unsupported,
    install_first: m.push_install_first,
    denied: m.push_denied,
    off: m.push_off,
    on: m.push_on,
  }
</script>

<svelte:head>
  <title>{m.push_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <h1>{m.push_title()}</h1>
  <p>{m.push_lead()}</p>

  <Card as="section" variant="outlined" aria-labelledby="push-device-title">
    <CardContent>
      <h2 id="push-device-title">{m.push_this_device()}</h2>
      <noscript><p>{m.push_js_required()}</p></noscript>
      <!-- One status for everything, failures included, so all of it is announced. -->
      <p role="status" aria-busy={(!failed && current === "checking") || undefined}>{failed ? m.push_failed() : current === "checking" ? m.loading() : status[current]()}</p>
      {#if current === "on" || current === "off"}
        <Button variant={current === "on" ? "outlined" : "filled"} color="primary" aria-disabled={busy || undefined} aria-busy={busy || undefined} onclick={toggle}>
          {current === "on" ? m.push_turn_off() : m.push_turn_on()}
        </Button>
      {/if}
    </CardContent>
  </Card>
  {#if data.devices}
    <p class="fh-muted">{m.push_devices({ count: data.devices })}</p>
  {/if}
</main>
