<script lang="ts">
  import Shoutbox from "#lib/components/Shoutbox.svelte"
  import { m } from "#lib/paraglide/messages.js"

  let { data, form } = $props()
</script>

<svelte:head>
  <title>{m.shoutbox_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column fh-shout-page">
  <h1>📣 {m.shoutbox_title()}</h1>
  <p class="fh-muted">{m.shoutbox_intro()}</p>
  <Shoutbox me={data.user!} initial={data.shouts} now={data.now} {form} />
</main>
