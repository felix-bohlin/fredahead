<script lang="ts">
  import "../app.css"
  import AppShell from "#lib/components/AppShell.svelte"

  let { children, data } = $props()
</script>

{#if data.user}
  <AppShell user={data.user} seeding={data.seeding}>
    {@render children()}
  </AppShell>
{:else}
  {@render children()}
{/if}
