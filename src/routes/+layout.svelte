<script lang="ts">
  import "../app.css"
  import { Progress, Toaster } from "opui-css/svelte"
  import { onMount } from "svelte"
  import { MediaQuery } from "svelte/reactivity"
  import { navigating } from "$app/state"
  import AppShell from "#lib/components/AppShell.svelte"
  // Catches Android's install prompt as early as it comes (client/install.svelte.ts).
  import "#lib/client/install.svelte.ts"
  import { installLightDismiss } from "#lib/client/light-dismiss.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { children, data } = $props()

  // Toasts sit at the bottom, except where the tab bar is (phones and
  // tablets, see app.css): there they come in at the top.
  const tabbar = new MediaQuery("width < 56rem", false)

  // Going to another page (a link, a feed tab, "Visa äldre"): a thin bar
  // at the top once it takes a moment, so a slow tap doesn't look ignored.
  let slowNavigation = $state(false)
  $effect(() => {
    if (!navigating.to) {
      slowNavigation = false
      return
    }
    const timer = setTimeout(() => (slowNavigation = true), 250)
    return () => clearTimeout(timer)
  })

  // Marks the page as interactive (the e2e tests wait for it before clicking
  // enhanced forms; before hydration they post the no-JavaScript way).
  onMount(() => {
    document.documentElement.dataset.hydrated = ""
  })

  // A tap outside closes a drawer or dialog in Safari too (no `closedby` there yet).
  onMount(installLightDismiss)
</script>

<svelte:head>
  <!-- Without JavaScript: the comment fields that wait behind 💬 show, and
       so does what stands in for a sheet (a chat message's delete), while
       what needs a script (💬, adding photos, a message's ···) doesn't. -->
  <noscript>
    <style>
      .fh-comment-form-folded, .fh-comments-empty { display: grid !important; }
      .fh-nojs-only { display: revert !important; }
      .fh-comment-toggle, .fh-compose-photos, .fh-js-only { display: none !important; }
    </style>
  </noscript>
</svelte:head>

{#if slowNavigation}
  <Progress class="fh-nav-progress" aria-label={m.loading_page()} />
{/if}

{#if data.user}
  <AppShell user={data.user} seeding={data.seeding} pulseData={data.pulse} revealDay={data.celebrations?.revealDay ?? null} scheme={data.scheme} members={data.members}>
    {@render children()}
  </AppShell>
{:else}
  {@render children()}
{/if}

<!-- One stack for every confirmation toast (see src/lib/client/toast.ts). -->
<Toaster id="fh-toaster" closeLabel={m.close()} side={tabbar.current && data.user ? "block-start" : "block-end"} />
