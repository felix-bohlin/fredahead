<!--
  Confetti and a hello for the birthday person, once, after the claim. The
  confetti is CSS only and stays still for reduced motion.
-->
<script lang="ts">
  import { Button } from "opui-css/svelte"
  import Confetti from "#lib/components/Confetti.svelte"
  import { m } from "#lib/paraglide/messages.js"

  let { data } = $props()

  const first = $derived(data.bp.displayName.split(/\s+/)[0])
  const title = $derived(data.birthday ? m.reveal_title({ name: first }) : m.reveal_title_belated({ name: first }))
</script>

<svelte:head>
  <title>🎂 {title} · {m.site_name()}</title>
</svelte:head>

<Confetti />

<main class="fh-main ui-layout-column fh-reveal">
  <p class="fh-claim-cake" aria-hidden="true">🎂</p>
  <h1>{title}</h1>
  <p class="fh-reveal-lead">{m.reveal_lead()}</p>
  <!-- Only what there is: no "0 photos" on a big day. -->
  <ul class="fh-reveal-stats">
    {#if data.stats.members}<li><strong>{data.stats.members}</strong> {m.reveal_stat_members()}</li>{/if}
    {#if data.stats.wallPosts}<li><strong>{data.stats.wallPosts}</strong> {m.reveal_stat_wall({ count: data.stats.writers })}</li>{/if}
    {#if data.stats.photos}<li><strong>{data.stats.photos}</strong> {m.reveal_stat_photos()}</li>{/if}
  </ul>
  <p>{m.reveal_admin()}</p>
  <Button href="/u/{data.bp.username}" variant="filled" color="primary" size="large">{m.reveal_to_wall()} →</Button>
</main>
