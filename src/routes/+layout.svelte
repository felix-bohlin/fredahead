<script lang="ts">
  import "../app.css"
  import { Toaster } from "opui-css/svelte"
  import { onMount } from "svelte"
  import AppShell from "#lib/components/AppShell.svelte"
  import { m } from "#lib/paraglide/messages.js"

  let { children, data } = $props()

  // Marks the page as interactive (the e2e tests wait for it before clicking
  // enhanced forms; before hydration they post the no-JavaScript way).
  onMount(() => {
    document.documentElement.dataset.hydrated = ""
  })
</script>

{#if data.user}
  <AppShell user={data.user} pulseData={data.pulse} revealDay={data.celebrations?.revealDay ?? null} scheme={data.scheme} members={data.members}>
    {@render children()}
  </AppShell>
{:else}
  {@render children()}
{/if}

<!-- One stack for every confirmation toast (see src/lib/client/toast.ts). -->
<Toaster id="fh-toaster" closeLabel={m.close()} />
