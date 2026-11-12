<!--
  "Fixa ditt krypin!": a new member's first steps on the home page
  (domain/krypin.ts). Only the next three steps left are listed, each one
  tap away, so the card stays short;
  putting Fredahead on the home screen is a step on phones only and
  explains itself (iPhones have no install prompt). "Klar för nu" hides the
  card (a cookie, through a plain form).
-->
<script lang="ts">
  import { Button, Progress } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { once } from "#lib/client/once.ts"
  import { install, promptInstall } from "#lib/client/install.svelte.ts"
  import { KRYPIN_FRIENDS, type KrypinState } from "#lib/domain/krypin.ts"
  import { possessive } from "#lib/domain/names.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let {
    state: krypin,
    me,
    friends,
    inviter,
  }: {
    state: KrypinState
    me: string
    friends: number
    inviter: { username: string; displayName: string; friends: boolean } | null
  } = $props()

  // Installing counts as done once this is the installed app.
  const done = $derived(krypin.done + (install.installed ? 1 : 0))
  const next = $derived(
    krypin.steps.filter((one) => !one.done && !(one.step === "install" && install.installed)).slice(0, 3),
  )
</script>

<section class="fh-krypin" aria-labelledby="fh-krypin-title">
  <div class="fh-krypin-head">
    <h2 id="fh-krypin-title"><span aria-hidden="true">🏠</span> {m.krypin_title()}</h2>
    <p class="fh-muted">{m.krypin_lead({ done, total: krypin.total })}</p>
    <Progress value={done} max={krypin.total} aria-label={m.krypin_progress()} />
  </div>
  <ul class="fh-krypin-steps">
    {#each next as { step } (step)}
      <li class={step === "install" ? "fh-for-touch" : undefined}>
        {#if step === "avatar"}
          <a href="/u/{me}?edit=1"><span aria-hidden="true">📸</span> {m.krypin_avatar()} <span aria-hidden="true">→</span></a>
        {:else if step === "presentation"}
          <a href="/u/{me}?edit=1"><span aria-hidden="true">✍️</span> {m.krypin_presentation()} <span aria-hidden="true">→</span></a>
        {:else if step === "friends"}
          {#if inviter && !inviter.friends}
            <a href="/u/{inviter.username}"><span aria-hidden="true">🤝</span> {m.krypin_friend_inviter({ name: inviter.displayName })} <span aria-hidden="true">→</span></a>
          {:else}
            <a href="/members"><span aria-hidden="true">🤝</span> {m.krypin_friends({ count: friends, target: KRYPIN_FRIENDS })} <span aria-hidden="true">→</span></a>
          {/if}
        {:else if step === "wall"}
          <a href={inviter ? `/u/${inviter.username}#fh-wall-write` : "/members"}>
            <span aria-hidden="true">🖍️</span>
            {inviter ? m.krypin_wall_inviter({ owner: possessive(inviter.displayName, getLocale()) }) : m.krypin_wall()}
            <span aria-hidden="true">→</span>
          </a>
        {:else if step === "install"}
          <details>
            <summary><span aria-hidden="true">📲</span> {m.krypin_install()}</summary>
            {#if install.canPrompt}
              <Button type="button" size="small" variant="filled" color="primary" onclick={promptInstall}>{m.krypin_install_button()}</Button>
            {:else}
              <p class="fh-muted">{install.ios ? m.krypin_install_ios() : m.krypin_install_other()}</p>
            {/if}
          </details>
        {:else if step === "push"}
          <a href="/settings/notifications"><span aria-hidden="true">🔔</span> {m.krypin_push()} <span aria-hidden="true">→</span></a>
        {/if}
      </li>
    {/each}
  </ul>
  <form method="post" action="?/hideKrypin" use:enhance={once()}>
    <Button type="submit" size="small" variant="transparent">{m.krypin_hide()}</Button>
  </form>
</section>
