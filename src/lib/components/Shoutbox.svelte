<!--
  The shoutbox: one global stream of short lines, newest at the bottom, and a
  one-line form. The same component sits in the home page's side column, in
  the drawer behind the floating button and on /shouts; they share one list
  (client/shoutbox.svelte.ts), kept fresh while one is mounted. Mount only
  the visible one, so shout ids stay unique on the page.
-->
<script lang="ts">
  import { Button, Field } from "opui-css/svelte"
  import { onMount, tick, untrack } from "svelte"
  import { enhance, type SubmitFunction } from "$app/forms"
  import { mentionAutocomplete } from "#lib/client/mention-autocomplete.ts"
  import { once } from "#lib/client/once.ts"
  import { shoutbox } from "#lib/client/shoutbox.svelte.ts"
  import RichText from "#lib/components/RichText.svelte"
  import SkeletonRows from "#lib/components/SkeletonRows.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { SHOUT_MAX, type ShoutView } from "#lib/domain/shouts.ts"
  import { shortTime } from "#lib/domain/time.ts"
  import { describedBy } from "#lib/field.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let {
    me,
    initial,
    now = Date.now(),
    form = null,
    live = true,
  }: {
    me: { username: string; role: "member" | "admin" }
    /** Server-rendered shouts (the /shouts page); otherwise loaded on show. */
    initial?: ShoutView[]
    now?: number
    /** The page's action result (no JavaScript). */
    form?: { problem?: string; body?: string } | null
    /**
     * Announce new shouts as they arrive. Off in the home page's side column,
     * where they'd keep cutting in while someone reads the feed.
     */
    live?: boolean
  } = $props()

  const uid = $props.id()
  const bodyId = `${uid}-body`

  // Load (unless the server sent the list) and keep fresh while mounted.
  onMount(() => shoutbox.show(initial))

  // Polite only once the first list is in: the log would otherwise read out
  // every shout on screen when it loads.
  let settled = $state(false)
  $effect(() => {
    if (shoutbox.loaded && !settled) void tick().then(() => (settled = true))
  })
  // Said here, not in a toast: the toaster is outside the drawer's dialog,
  // and a modal dialog makes everything outside it inert.
  let said = $state("")

  // Before hydration (and without JavaScript) show what the server sent.
  const shouts = $derived(shoutbox.loaded ? shoutbox.shouts : (initial ?? []))
  const loaded = $derived(shoutbox.loaded || initial !== undefined)

  let problem = $state<string | undefined>(untrack(() => form?.problem))
  const problemText = $derived(
    problem === "too_long"
      ? m.shoutbox_problem_too_long({ max: SHOUT_MAX })
      : problem === "too_soon"
        ? m.shoutbox_problem_too_soon()
        : undefined,
  )

  let log = $state<HTMLElement>()
  // Keep the newest shout in view, unless someone scrolled up to read.
  let pinned = true
  const onScroll = () => {
    if (log) pinned = log.scrollHeight - log.scrollTop - log.clientHeight < 48
  }
  $effect(() => {
    void shouts.length
    if (!pinned) return
    void tick().then(() => log && (log.scrollTop = log.scrollHeight))
  })

  const send: SubmitFunction = once(() => {
    return async ({ result, formElement, update }) => {
      if (result.type === "success") {
        problem = undefined
        formElement.reset()
        pinned = true
        await shoutbox.refresh()
      } else if (result.type === "failure") {
        problem = String(result.data?.problem ?? "")
      } else {
        await update()
      }
    }
  })

  const remove = (id: number): SubmitFunction =>
    once(({ cancel }) => {
      if (!window.confirm(m.shoutbox_delete_confirm())) {
        cancel()
        return
      }
      return async ({ result }) => {
        if (result.type !== "success") return
        // Focus the next shout (or the previous, or the log) before this one goes.
        const item = document.getElementById(`shout-${id}`)
        const next = (item?.nextElementSibling ?? item?.previousElementSibling) as HTMLElement | null
        shoutbox.remove(id)
        said = m.shoutbox_deleted()
        await tick()
        if (next?.isConnected) {
          next.setAttribute("tabindex", "-1")
          next.focus()
        } else log?.focus()
      }
    })
</script>

<div class="fh-shoutbox">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (a scrolling box must be reachable by keyboard) -->
  <div
    class="fh-shouts"
    role="log"
    aria-label={m.shoutbox_title()}
    aria-live={live && settled ? "polite" : "off"}
    bind:this={log}
    onscroll={onScroll}
    tabindex="0"
  >
    {#if !loaded}
      <SkeletonRows count={4} />
    {:else if shouts.length}
      <ol>
        {#each shouts as shout (shout.id)}
          {@const gone = shout.author.status === "deleted"}
          {@const name = gone ? m.former_member() : shout.author.displayName}
          <li class="fh-shout" id="shout-{shout.id}">
            <UserAvatar {name} size="x-small" avatarKey={gone ? null : shout.author.avatarKey} href={gone ? undefined : `/u/${shout.author.username}`} decorative />
            <div class="fh-shout-body">
              <p class="fh-shout-meta">
                {#if gone}<strong>{name}</strong>{:else}<a class="fh-name" href="/u/{shout.author.username}">{name}</a>{/if}
                <time class="fh-muted" datetime={new Date(shout.createdAt).toISOString()}>{shortTime(shout.createdAt, now, getLocale())}</time>
              </p>
              <RichText text={shout.body} />
            </div>
            {#if shout.author.username === me.username || me.role === "admin"}
              <form method="post" action="/shouts?/delete" use:enhance={remove(shout.id)}>
                <input type="hidden" name="id" value={shout.id} />
                <Button type="submit" size="x-small" variant="transparent" aria-label={m.shoutbox_delete_from({ name })}>×</Button>
              </form>
            {/if}
          </li>
        {/each}
      </ol>
    {:else}
      <p class="fh-muted">{m.shoutbox_empty()}</p>
    {/if}
  </div>

  <p class="ui-sr-only" role="status">{said}</p>

  <form method="post" action="/shouts?/shout" class="fh-shout-form" use:enhance={send}>
    <Field for={bodyId} label={m.shoutbox_label()} hideLabel endText={problemText}>
      <input
        id={bodyId}
        placeholder={m.shoutbox_placeholder()}
        name="body"
        maxlength={SHOUT_MAX}
        autocomplete="off"
        required
        defaultValue={form?.body ?? ""}
        aria-invalid={problemText ? "true" : undefined}
        aria-describedby={describedBy(bodyId, { "end-text": problemText })}
        {@attach mentionAutocomplete()}
      />
    </Field>
    <Button type="submit" variant="filled" color="primary">{m.shoutbox_send()}</Button>
  </form>
</div>
