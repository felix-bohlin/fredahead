<!--
  Fredahead's reactions on a subject: the opui-next Reactions form, enhanced.
  Without JavaScript it posts to /s/<id>?/react and comes back. With it:
  repeat clicks are ignored while one is saved, the picker closes, the page
  data refreshes in place (no optimistic counts) and the change is announced.
-->
<script lang="ts">
  import { tick } from "svelte"
  import { fromAction } from "svelte/attachments"
  import { enhance } from "$app/forms"
  import { invalidateAll } from "$app/navigation"
  import { toast } from "opui-css/svelte"
  import Reactions from "#lib/opui-next/components/Reactions/Reactions.svelte"
  import {
    parseReactionChoice,
    REACTIONS,
    reactionChoice,
    reactionPills,
    type ReactionCounts,
    type ReactionId,
  } from "#lib/domain/reactions.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let {
    subjectId,
    counts,
    mine,
    back,
    who = true,
  }: {
    subjectId: number
    counts: ReactionCounts | null | undefined
    mine: ReactionId[]
    /** Where the no-JavaScript submit returns to. */
    back: string
    /** Show the "who reacted?" link. */
    who?: boolean
  } = $props()

  let status = $state("")
  const locale = $derived(getLocale())
  const items = $derived(
    reactionPills(counts, mine, locale).map((pill) => ({
      value: reactionChoice(pill.id, pill.mine),
      glyph: pill.glyph,
      label: m.reaction_label({ name: pill.name, count: pill.count }),
      count: pill.count,
      pressed: pill.mine,
    })),
  )
  const choices = $derived(
    REACTIONS.map((reaction) => ({
      value: reactionChoice(reaction.id, mine.includes(reaction.id)),
      glyph: reaction.glyph,
      label: reaction[locale],
    })),
  )
  const total = $derived(items.reduce((sum, item) => sum + item.count, 0))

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
    return async ({ result }) => {
      if (result.type === "redirect" || result.type === "success") {
        await invalidateAll()
        status = choice?.on ? m.reaction_added({ name }) : m.reaction_removed({ name })
      } else {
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

<div class="fh-reactions">
  <Reactions
    id="r-{subjectId}"
    action="/s/{subjectId}?/react"
    {items}
    {choices}
    label={m.reaction_group()}
    addLabel={m.reaction_add()}
    {status}
    {@attach fromAction(enhance, () => submit)}
  >
    <input type="hidden" name="back" value={back} />
  </Reactions>
  {#if who && total > 0}
    <a class="fh-muted fh-who" href="/s/{subjectId}/reactions">{m.reaction_who()}</a>
  {/if}
</div>
