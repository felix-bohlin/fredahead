<script lang="ts">
  import { onDestroy } from "svelte"
  import { renderSVG } from "uqr"
  import { Button, Callout, CalloutContent, Card, CardContent, CardHeader } from "opui-css/svelte"
  import { DEVICE_LINK_POLL_MS } from "#lib/domain/device-link.ts"
  import { m } from "#lib/paraglide/messages.js"

  type State =
    | { step: "idle" }
    | { step: "waiting"; code: string; qr: string }
    | { step: "done" }
    | { step: "problem"; message: string }

  let view = $state<State>({ step: "idle" })
  let timer: ReturnType<typeof setTimeout> | undefined

  async function start() {
    clearTimeout(timer)
    const res = await fetch("/api/device-link", { method: "POST" })
    if (!res.ok) {
      view = { step: "problem", message: res.status === 429 ? m.link_rate_limited() : m.link_failed() }
      return
    }
    const { code, approveUrl } = (await res.json()) as { code: string; approveUrl: string }
    // The QR is drawn from our own URL, so the SVG is safe to inline.
    view = { step: "waiting", code, qr: renderSVG(approveUrl, { border: 1 }) }
    poll()
  }

  function poll() {
    timer = setTimeout(async () => {
      const res = await fetch("/api/device-link/status").catch(() => null)
      const { status } = res?.ok ? ((await res.json()) as { status: string }) : { status: "pending" }
      if (status === "pending") return poll()
      if (status === "approved") return claim()
      view = {
        step: "problem",
        message: status === "denied" ? m.link_denied() : m.link_expired(),
      }
    }, DEVICE_LINK_POLL_MS)
  }

  async function claim() {
    const res = await fetch("/api/device-link/claim", { method: "POST" })
    if (!res.ok) {
      view = { step: "problem", message: m.link_expired() }
      return
    }
    view = { step: "done" }
    const { redirect } = (await res.json()) as { redirect: string }
    window.location.assign(redirect)
  }

  onDestroy(() => clearTimeout(timer))

  let codeEl = $state<HTMLElement>()
  const announcement = $derived(
    view.step === "waiting"
      ? m.link_announce({ code: view.code.split("").join(" ") })
      : view.step === "problem"
        ? view.message
        : "",
  )
  // The button that started it is gone: focus the code.
  $effect(() => {
    if (view.step === "waiting") codeEl?.focus()
  })
</script>

<svelte:head>
  <title>{m.link_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-page">
  <Card as="section" variant="outlined" density="spacious" class="fh-hero">
    <CardHeader>
      <h1>{m.link_title()}</h1>
      <p>{m.link_lead()}</p>
    </CardHeader>
    <CardContent>
      <noscript><p>{m.js_required()}</p></noscript>
      {#if view.step === "idle"}
        <Button variant="filled" color="primary" onclick={start}>{m.link_start()}</Button>
      {:else if view.step === "waiting"}
        <p>{m.link_step_scan()}</p>
        <div class="fh-link-code">
          <figure class="fh-qr" aria-label={m.link_qr_label()}>{@html view.qr}</figure>
          <p>
            <span class="fh-muted">{m.link_code_label()}</span>
            <output class="fh-code" data-testid="device-code" tabindex="-1" bind:this={codeEl}>{view.code}</output>
          </p>
        </div>
        <p class="fh-muted">{m.link_waiting()}</p>
      {:else if view.step === "problem"}
        <Callout severity="warning"><CalloutContent><p>{view.message}</p></CalloutContent></Callout>
        <Button variant="filled" color="primary" onclick={start}>{m.link_new_code()}</Button>
      {/if}
      <!-- Always present: the code (letter by letter) and problems are read out. -->
      <p class="ui-sr-only" role="status">{announcement}</p>
    </CardContent>
  </Card>
</main>
