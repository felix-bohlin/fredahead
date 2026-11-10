<script lang="ts">
  import "../app.css"
  import { Toaster } from "opui-css/svelte"
  import AppShell from "#lib/components/AppShell.svelte"
  import { m } from "#lib/paraglide/messages.js"

  let { children, data } = $props()
</script>

{#if data.user}
  <AppShell user={data.user} seeding={data.seeding} pulseData={data.pulse}>
    {@render children()}
  </AppShell>
{:else}
  {@render children()}
{/if}

<!-- One stack for every confirmation toast (see src/lib/client/toast.ts). -->
<Toaster id="fh-toaster" closeLabel={m.close()} />
