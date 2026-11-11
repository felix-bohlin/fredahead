<script lang="ts">
  import ReactorList from "#lib/components/ReactorList.svelte"
  import { m } from "#lib/paraglide/messages.js"

  let { data } = $props()
</script>

<svelte:head>
  <title>{m.reactions_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <p><a href={data.back}>← {m.reactions_back()}</a></p>
  <h1>{m.reactions_title()}</h1>
  <ReactorList groups={data.groups} />
</main>
