<!--
  The profile hover card: rest the mouse on any link to a profile (a name, an
  @mention, a linked avatar) and a little card pops up with the avatar,
  status, level and a way to the wall or a message. One for the whole app (in
  the app shell), driven by event delegation, so the links stay plain links.

  It can also add them as a friend, say yes to their ask, or take your own
  ask back (an "Ångra" right there, for a slip of the mouse). Saying no,
  unfriending and bästisar stay on the profile. The buttons post JSON and
  the card swaps in the fresh card it gets back.

  Mouse only: on touch a tap already opens the profile, and for the keyboard
  the card would only repeat what the profile page says. It's a manual
  popover (top layer, no light dismiss), placed next to the link by script.
-->
<script lang="ts">
  import { Button } from "opui-css/svelte"
  import { tick } from "svelte"
  import { afterNavigate, invalidateAll } from "$app/navigation"
  import { confirmToast } from "#lib/client/toast.ts"
  import Icon from "#lib/components/Icon.svelte"
  import MoodBadge from "#lib/components/MoodBadge.svelte"
  import SkeletonRows from "#lib/components/SkeletonRows.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { parseMood } from "#lib/domain/moods.ts"
  import { profileUsername } from "#lib/domain/profile-links.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"
  import type { ProfileCard } from "#lib/server/services/profiles.ts"

  /** How long the mouse rests on a link before the card opens. */
  const OPEN_MS = 450
  /** Grace to travel from the link onto the card (and back) without it closing. */
  const CLOSE_MS = 250
  /** The gap between the link and the card. */
  const GAP = 8
  /** Keeps the card off the window's edges. */
  const MARGIN = 8
  /** How long a friend button may take before it spins (as in client/once.ts). */
  const SPIN_AFTER_MS = 200

  type CardAction = "request" | "accept" | "cancel"

  let panel = $state<HTMLElement>()
  let username = $state<string | null>(null)
  let status = $state<"loading" | "failed" | "ready">("loading")
  let card = $state<ProfileCard | null>(null)
  /** A friend button on its way, and whose card it was pressed on. */
  let sending = $state<{ name: string; action: CardAction } | null>(null)
  let spinning = $state(false)
  /** Whose card's friend button just failed (shown inline, on that card). */
  let failedFor = $state<string | null>(null)

  let anchor: HTMLElement | null = null
  let openTimer: ReturnType<typeof setTimeout> | undefined
  let closeTimer: ReturnType<typeof setTimeout> | undefined
  /**
   * Cards already fetched on this page. Emptied on every navigation and form
   * post: the card's friend buttons follow where you stand, and a friend
   * request sent from the profile (or answered in Notiser) changes that.
   */
  const cache = new Map<string, Promise<ProfileCard>>()
  const forget = () => cache.clear()

  function fetchCard(name: string) {
    let pending = cache.get(name)
    if (!pending) {
      pending = fetch(`/api/members/${encodeURIComponent(name)}`, { headers: { accept: "application/json" } }).then(
        async (response) => {
          if (!response.ok) throw new Error(String(response.status))
          return (await response.json()) as ProfileCard
        },
      )
      // A failure isn't remembered: the next hover tries again.
      pending.catch(() => cache.delete(name))
      cache.set(name, pending)
    }
    return pending
  }

  /** The profile link a pointer event happened on, unless it's in the card itself. */
  function profileLink(target: EventTarget | null) {
    if (!(target instanceof Element)) return null
    const link = target.closest<HTMLAnchorElement>("a[href]")
    if (!link || panel?.contains(link)) return null
    if (link.closest("[data-no-hovercard]")) return null
    const name = profileUsername(new URL(link.href), location.origin)
    return name ? { link, name } : null
  }

  function place() {
    if (!panel || !anchor?.isConnected) return
    // A name that wraps onto two lines: stick to the line the mouse found first.
    const rect = anchor.getClientRects()[0] ?? anchor.getBoundingClientRect()
    const { offsetWidth: width, offsetHeight: height } = panel
    const below = rect.bottom + GAP + height <= innerHeight - MARGIN || rect.top - GAP - height < MARGIN
    const top = below ? rect.bottom + GAP : rect.top - GAP - height
    const left = Math.min(Math.max(rect.left, MARGIN), innerWidth - width - MARGIN)
    panel.style.top = `${Math.max(top, MARGIN)}px`
    panel.style.left = `${Math.max(left, MARGIN)}px`
    panel.dataset.side = below ? "below" : "above"
  }

  async function show(link: HTMLElement, name: string) {
    anchor = link
    username = name
    failedFor = null
    const pending = fetchCard(name)
    status = "loading"
    card = null
    if (panel && !panel.matches(":popover-open")) panel.showPopover()
    await tick()
    place()
    try {
      const result = await pending
      if (username !== name) return
      card = result
      status = "ready"
    } catch {
      if (username !== name) return
      status = "failed"
    }
    await tick()
    place()
  }

  function hide() {
    clearTimeout(openTimer)
    clearTimeout(closeTimer)
    anchor = null
    username = null
    if (panel?.matches(":popover-open")) panel.hidePopover()
  }

  function scheduleClose() {
    clearTimeout(openTimer)
    clearTimeout(closeTimer)
    closeTimer = setTimeout(hide, CLOSE_MS)
  }

  function onPointerOver(event: PointerEvent) {
    if (event.pointerType !== "mouse") return
    if (panel?.contains(event.target as Node)) {
      clearTimeout(closeTimer)
      return
    }
    const found = profileLink(event.target)
    if (!found) return
    clearTimeout(closeTimer)
    if (found.link === anchor) return
    clearTimeout(openTimer)
    // Already showing someone: moving straight to another name switches quickly.
    const wait = username ? OPEN_MS / 2 : OPEN_MS
    // Start loading while the mouse rests, so the card opens with its content.
    void fetchCard(found.name).catch(() => {})
    openTimer = setTimeout(() => void show(found.link, found.name), wait)
  }

  function onPointerOut(event: PointerEvent) {
    if (event.pointerType !== "mouse") return
    const from = event.target as Node
    const to = event.relatedTarget as Node | null
    const inPanel = (node: Node | null) => !!node && !!panel?.contains(node)
    const fromLink = profileLink(from)?.link
    // Moving within the same link, or within the card, isn't leaving.
    if (fromLink && to && fromLink.contains(to)) return
    if (inPanel(from) && inPanel(to)) return
    if (fromLink || inPanel(from)) {
      clearTimeout(openTimer)
      if (username) scheduleClose()
    }
  }

  $effect(() => {
    const options = { passive: true }
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && hide()
    document.addEventListener("pointerover", onPointerOver, options)
    document.addEventListener("pointerout", onPointerOut, options)
    // A click (on the link, or anywhere) means the card has done its job.
    document.addEventListener("pointerdown", onPointerDown, options)
    document.addEventListener("keydown", onKey)
    document.addEventListener("submit", forget, { capture: true })
    addEventListener("scroll", hide, { passive: true, capture: true })
    addEventListener("resize", hide, options)
    return () => {
      hide()
      document.removeEventListener("pointerover", onPointerOver)
      document.removeEventListener("pointerout", onPointerOut)
      document.removeEventListener("pointerdown", onPointerDown)
      document.removeEventListener("keydown", onKey)
      document.removeEventListener("submit", forget, { capture: true })
      removeEventListener("scroll", hide, { capture: true })
      removeEventListener("resize", hide)
    }
  })

  function onPointerDown(event: PointerEvent) {
    if (!panel?.contains(event.target as Node)) hide()
  }

  afterNavigate(() => {
    hide()
    forget()
  })

  async function friend(action: CardAction) {
    if (!card || sending) return
    const name = card.username
    sending = { name, action }
    failedFor = null
    const spin = setTimeout(() => (spinning = true), SPIN_AFTER_MS)
    try {
      const response = await fetch(`/api/members/${encodeURIComponent(name)}/friend`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ do: action }),
      })
      if (!response.ok) throw new Error(String(response.status))
      const result = (await response.json()) as { done: boolean; card: ProfileCard }
      cache.set(name, Promise.resolve(result.card))
      if (username === name) {
        card = result.card
        await tick()
        place()
      }
      // Nothing done means the card was out of date: it has caught up, no toast.
      if (result.done) confirmToast(action === "request" ? m.friend_toast_sent() : m.friend_toast_done())
      // The page under the card (their profile, the notifications) catches up too.
      void invalidateAll()
    } catch {
      failedFor = name
    } finally {
      clearTimeout(spin)
      sending = null
      spinning = false
    }
  }

  /** The card is aria-hidden: a click on its buttons mustn't move focus into it. */
  function keepFocus(event: MouseEvent) {
    if ((event.target as Element).closest("button")) event.preventDefault()
  }

  const level = $derived(card ? m.level_line({ number: card.level.number, title: card.level[getLocale()] }) : "")
</script>

{#snippet friendButton(action: CardAction, label: string, variant: "filled" | "outlined")}
  {@const busy = sending?.name === card?.username}
  <Button
    type="button"
    size="small"
    {variant}
    color={variant === "filled" ? "primary" : undefined}
    tabindex={-1}
    aria-disabled={busy ? "true" : undefined}
    aria-busy={busy && spinning && sending?.action === action ? "true" : undefined}
    onclick={() => void friend(action)}
  >
    {label}
  </Button>
{/snippet}

<!-- Not a dialog: it never takes focus, and everything in it is on the profile too. -->
<!-- svelte-ignore a11y_no_static_element_interactions (only keeps focus where it was) -->
<div bind:this={panel} popover="manual" class="fh-hovercard" aria-hidden="true" data-status={status} onmousedown={keepFocus}>
  {#if status === "ready" && card}
    <div class="fh-hovercard-head">
      <UserAvatar
        name={card.displayName}
        size="medium"
        avatarKey={card.avatarKey}
        crown={card.isBirthdayPerson}
        href="/u/{card.username}"
        decorative
      />
      <hgroup>
        <p class="fh-hovercard-name"><a class="fh-name" href="/u/{card.username}" tabindex="-1">{card.displayName}</a></p>
        <p class="fh-muted">@{card.username}</p>
      </hgroup>
    </div>
    {#if card.status === "placeholder"}
      <p class="fh-muted">{m.hovercard_not_here({ name: card.displayName })}</p>
    {:else}
      {#if card.statusText || parseMood(card.statusMood)}
        {@const mood = parseMood(card.statusMood)}
        <p class="fh-status">{#if mood}<MoodBadge {mood} label />{/if} {#if card.statusText}”{card.statusText}”{/if}</p>
      {/if}
      <p class="fh-hovercard-facts">
        <span><strong>{level}</strong></span>
        <span class="fh-muted">{m.profile_friends({ count: card.friends })}</span>
      </p>
      {#if card.bestFriendUsername}
        <p class="fh-hovercard-facts">
          <span>{m.profile_best_friend()} <a class="fh-name" href="/u/{card.bestFriendUsername}" tabindex="-1">{card.bestFriendName}</a> 💖</span>
        </p>
      {/if}
      {#if card.relation === "self"}
        <p class="fh-muted">{m.hovercard_you()}</p>
      {:else if card.relation === "friends"}
        <p class="fh-muted">{m.friend_are()}</p>
      {:else if card.relation === "request_received"}
        <p class="fh-hovercard-friend">
          <strong>{m.friend_wants({ name: card.displayName })}</strong>
          {@render friendButton("accept", m.friend_accept(), "filled")}
        </p>
      {:else if card.relation === "request_sent"}
        <p class="fh-hovercard-friend">
          <span class="fh-muted">{m.friend_sent()}</span>
          {@render friendButton("cancel", m.friend_cancel(), "outlined")}
        </p>
      {/if}
      {#if failedFor === card.username}
        <p class="fh-error">{m.hovercard_friend_failed()}</p>
      {/if}
    {/if}
    <div class="ui-layout-row ui-small">
      <Button href="/u/{card.username}" size="small" variant="filled" color="primary" tabindex={-1}>{m.hovercard_wall()}</Button>
      {#if card.relation !== "self" && card.status === "active"}
        {#if card.relation === "none"}
          {@render friendButton("request", m.friend_add(), "outlined")}
        {/if}
        <Button
          href="/messages/{card.username}"
          size="small"
          variant="outlined"
          round
          aria-label={m.profile_message()}
          title={m.profile_message()}
          tabindex={-1}
        >
          <Icon name="chat" />
        </Button>
      {/if}
    </div>
  {:else if status === "failed"}
    <p class="fh-muted">{m.hovercard_failed()}</p>
  {:else}
    <SkeletonRows count={1} />
  {/if}
</div>
