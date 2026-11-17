<!--
  Fredahead's reactions on a subject: the opui-next Reactions form, enhanced.
  Without JavaScript it posts to /s/<id>?/react and comes back. With it:
  the pill and count change at once (optimistic), repeat clicks are ignored
  while one is saved, the picker closes, the change is announced, and the
  page data refreshes in the background (the layout announces level-ups).
  If saving fails, the pill goes back and a toast says so.

  Who reacted: hover a pill (or focus it from the keyboard) for a tooltip of
  the names behind that reaction. Hold a pill (or right-click it) for the
  drawer with everyone. Without JavaScript a "who reacted?" link goes to a
  plain page instead (/s/<id>/reactions).
-->
<script lang="ts">
  import { tick } from "svelte"
  import { fromAction, type Attachment } from "svelte/attachments"
  import { enhance } from "$app/forms"
  import { invalidateAll } from "$app/navigation"
  import { toast } from "opui-css/svelte"
  import { longPress } from "#lib/client/long-press.ts"
  import { fetchReactors, reactors } from "#lib/client/reactors.svelte.ts"
  import Reactions from "#lib/opui-next/components/Reactions/Reactions.svelte"
  import {
    parseReactionChoice,
    REACTIONS,
    reactionChoice,
    reactionPills,
    type ReactionCounts,
    type ReactionId,
  } from "#lib/domain/reactions.ts"
  import type { ReactorGroup } from "#lib/server/services/reactions.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let {
    subjectId,
    counts,
    mine,
    back,
    oneTap = true,
  }: {
    subjectId: number
    counts: ReactionCounts | null | undefined
    mine: ReactionId[]
    /** Where the no-JavaScript submit returns to. */
    back: string
    /**
     * 👍 as the first pill, also before anyone has used it, so liking takes
     * one tap. Off under chat bubbles, where a pill on every message would
     * be noise and reacting is in the message's own sheet.
     */
    oneTap?: boolean
  } = $props()

  let status = $state("")
  const locale = $derived(getLocale())

  // The tapped reaction, shown before the server has it. Dropped once fresh
  // counts arrive from the server (or if saving fails).
  let optimistic = $state<{ counts: ReactionCounts; mine: ReactionId[] } | null>(null)
  $effect.pre(() => {
    void [counts, mine]
    optimistic = null
  })
  const shownCounts = $derived(optimistic?.counts ?? counts)
  const shownMine = $derived(optimistic?.mine ?? mine)

  const items = $derived(
    reactionPills(shownCounts, shownMine, locale).map((pill) => ({
      value: reactionChoice(pill.id, pill.mine),
      glyph: pill.glyph,
      label: m.reaction_label({ name: pill.name, count: pill.count }),
      count: pill.count,
      pressed: pill.mine,
    })),
  )
  const choices = $derived(
    REACTIONS.map((reaction) => ({
      value: reactionChoice(reaction.id, shownMine.includes(reaction.id)),
      glyph: reaction.glyph,
      label: reaction[locale],
    })),
  )
  const total = $derived(items.reduce((sum, item) => sum + item.count, 0))

  // Holding a pill shows who reacted, with that reaction's people first.
  const hold = longPress(".ui-reaction:not(.ui-unused)", (pill, released) => {
    const first = parseReactionChoice((pill as HTMLButtonElement).value)?.emoji
    void reactors.open(subjectId, { first, released })
  })

  // Hovering a pill shows who reacted with it, in a tooltip above it.
  const TIP_DELAY_MS = 300
  /** Leaving a pill for its tooltip (or back) doesn't hide it. */
  const TIP_GRACE_MS = 150
  /** Names in the tooltip; the rest are counted. */
  const TIP_NAMES = 10
  const tipId = $derived(`r-${subjectId}-who`)
  let tip = $state<HTMLElement>()
  let tipGroup = $state<ReactorGroup | null>(null)
  const tipNames = $derived(
    (tipGroup?.people ?? [])
      .slice(0, TIP_NAMES)
      .map((person) => (person.status === "deleted" ? m.former_member() : person.displayName)),
  )
  const tipMore = $derived(Math.max(0, (tipGroup?.people.length ?? 0) - TIP_NAMES))

  // The names, fetched on the first hover and again once the counts change.
  const countsKey = $derived(JSON.stringify(shownCounts ?? {}))
  let fetched: { key: string; groups: Promise<ReactorGroup[]> } | null = null
  function reactorGroups() {
    if (fetched?.key !== countsKey) {
      const groups = fetchReactors(subjectId)
      const entry = { key: countsKey, groups }
      fetched = entry
      groups.catch(() => {
        if (fetched === entry) fetched = null
      })
    }
    return fetched.groups
  }

  /** The pill the tooltip is showing for, or about to. */
  let tipFor: HTMLButtonElement | null = null
  let tipTimer: ReturnType<typeof setTimeout> | undefined
  let hideTimer: ReturnType<typeof setTimeout> | undefined

  function showTip(pill: HTMLButtonElement) {
    clearTimeout(hideTimer)
    if (tipFor === pill) return
    hideTip()
    const id = parseReactionChoice(pill.value)?.emoji
    if (!id) return
    tipFor = pill
    const wait = new Promise((resolve) => (tipTimer = setTimeout(resolve, TIP_DELAY_MS)))
    Promise.all([reactorGroups(), wait]).then(
      async ([groups]) => {
        const group = groups.find((each) => each.id === id)
        if (tipFor !== pill || !group || !tip) return
        tipGroup = group
        await tick()
        if (tipFor !== pill || !pill.isConnected) return
        pill.style.setProperty("anchor-name", "--fh-pill")
        pill.setAttribute("aria-describedby", tipId)
        tip.showPopover()
      },
      () => {},
    )
  }
  function hideTip() {
    clearTimeout(tipTimer)
    clearTimeout(hideTimer)
    if (!tipFor) return
    tipFor.style.removeProperty("anchor-name")
    tipFor.removeAttribute("aria-describedby")
    tipFor = null
    if (tip?.matches(":popover-open")) tip.hidePopover()
  }
  const pillOf = (event: Event) =>
    event.target instanceof Element
      ? event.target.closest<HTMLButtonElement>(".ui-reaction:not(.ui-unused)")
      : null
  function over(event: PointerEvent) {
    // Fingers hold a pill instead (the drawer).
    if (event.pointerType === "touch") return
    const pill = pillOf(event)
    if (pill) showTip(pill)
    else if (tip?.contains(event.target as Node)) clearTimeout(hideTimer)
  }
  function out(event: PointerEvent) {
    if (event.pointerType === "touch" || !tipFor) return
    clearTimeout(hideTimer)
    hideTimer = setTimeout(hideTip, TIP_GRACE_MS)
  }
  function focusIn(event: FocusEvent) {
    const pill = pillOf(event)
    if (pill?.matches(":focus-visible")) showTip(pill)
  }
  function focusOut(event: FocusEvent) {
    if (pillOf(event) === tipFor) hideTip()
  }
  // Escape hides it, wherever focus is.
  function keydown(event: KeyboardEvent) {
    if (event.key === "Escape" && tipFor) hideTip()
  }
  const tips: Attachment<HTMLElement> = (node) => {
    node.addEventListener("pointerover", over)
    node.addEventListener("pointerout", out)
    node.addEventListener("pointerdown", hideTip)
    node.addEventListener("focusin", focusIn)
    node.addEventListener("focusout", focusOut)
    return () => {
      hideTip()
      node.removeEventListener("pointerover", over)
      node.removeEventListener("pointerout", out)
      node.removeEventListener("pointerdown", hideTip)
      node.removeEventListener("focusin", focusIn)
      node.removeEventListener("focusout", focusOut)
    }
  }

  // The exact type enhance() takes, for use through fromAction().
  type Submit = NonNullable<Parameters<typeof enhance>[1]>

  let pending = false
  const submit: Submit = ({ formElement, submitter, cancel }) => {
    if (pending) {
      cancel()
      return
    }
    pending = true
    // Was the keyboard here? Then keep it here, even if this pill goes away.
    const hadFocus = formElement.contains(document.activeElement)
    formElement.setAttribute("aria-busy", "true")
    formElement.querySelector<HTMLElement>(":popover-open")?.hidePopover()
    const choice = parseReactionChoice((submitter as HTMLButtonElement | null)?.value)
    // Lowercase in a sentence: "Du reagerade med hjärta."
    const name = (REACTIONS.find((reaction) => reaction.id === choice?.emoji)?.[locale] ?? "").toLocaleLowerCase(locale)
    if (choice) {
      const base = { ...shownCounts }
      const had = shownMine.includes(choice.emoji)
      if (choice.on && !had) base[choice.emoji] = (base[choice.emoji] ?? 0) + 1
      if (!choice.on && had) base[choice.emoji] = Math.max(0, (base[choice.emoji] ?? 0) - 1)
      optimistic = {
        counts: base,
        mine: choice.on ? [...new Set([...shownMine, choice.emoji])] : shownMine.filter((id) => id !== choice.emoji),
      }
    }
    return async ({ result }) => {
      if (result.type === "redirect" || result.type === "success") {
        status = choice?.on ? m.reaction_added({ name }) : m.reaction_removed({ name })
        // Fresh counts (others may have reacted too) without waiting for them.
        void invalidateAll()
      } else {
        optimistic = null
        toast.critical(m.reaction_failed())
      }
      pending = false
      formElement.removeAttribute("aria-busy")
      await tick()
      if (hadFocus && !formElement.contains(document.activeElement))
        formElement.querySelector<HTMLElement>(".ui-reactions-add")?.focus()
    }
  }
</script>

<svelte:window onkeydown={keydown} />

<div class="fh-reactions" {@attach hold} {@attach tips}>
  <Reactions
    id="r-{subjectId}"
    action="/s/{subjectId}?/react"
    {items}
    {choices}
    label={m.reaction_group()}
    addLabel={m.reaction_add()}
    quick={oneTap ? "👍" : undefined}
    {status}
    {@attach fromAction(enhance, () => submit)}
  >
    <input type="hidden" name="back" value={back} />
  </Reactions>
  {#if total > 0}
    <!-- Only without JavaScript: with it, hover or hold a pill. -->
    <a class="fh-muted fh-who" href="/s/{subjectId}/reactions">{m.reaction_who()}</a>
  {/if}
  <div
    class="fh-reactors-tip"
    id={tipId}
    popover="manual"
    role="tooltip"
    bind:this={tip}
    ontoggle={(event) => {
      if ((event as ToggleEvent).newState === "closed") hideTip()
    }}
  >
    {#if tipGroup}
      <strong class="fh-reactors-tip-title">
        <span aria-hidden="true">{tipGroup.glyph}</span>
        {REACTIONS.find((reaction) => reaction.id === tipGroup?.id)?.[locale]}
      </strong>
      {#each tipNames as name, index (index)}
        <span>{name}</span>
      {/each}
      {#if tipMore > 0}<span>{m.reaction_who_more({ count: tipMore })}</span>{/if}
    {/if}
  </div>
</div>
