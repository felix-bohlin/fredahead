<!--
  Reactions: a form of toggle-like submit buttons (aria-pressed) with counts,
  and a horizontal Menu to pick any reaction. Each button submits what should
  happen, so repeated submits are harmless. Works without JavaScript.

  Upstream-shaped for Open Props UI (supersedes felix-bohlin/ui#422).
-->
<script lang="ts">
  import { Menu } from "opui-css/svelte"
  import type { Props } from "./types.svelte"

  let {
    id,
    action,
    items,
    choices,
    label,
    addLabel,
    name = "reaction",
    status = "",
    quick,
    class: className,
    children,
    ...rest
  }: Props = $props()

  const pickerId = $derived(`${id}-picker`)

  // The one-tap reaction comes first, also before anyone has used it.
  const pills = $derived.by(() => {
    if (!quick) return items
    const rest = items.filter((item) => item.glyph !== quick)
    const used = items.find((item) => item.glyph === quick)
    if (used) return [used, ...rest]
    const choice = choices.find((choice) => choice.glyph === quick)
    return choice ? [{ ...choice, count: 0, pressed: false }, ...rest] : items
  })
</script>

<form class={["ui-reactions", className]} method="post" {action} {id} {...rest}>
  {@render children?.()}
  <!-- A group, not a labelled form: a form with a name is a landmark, and a
       feed would have one per post. -->
  <div class="ui-reactions-group" role="group" aria-label={label}>
  <!-- Keyed by the emoji, not the value: the value flips between add and
       remove, and a new element would drop keyboard focus. -->
  {#each pills as item (item.glyph)}
    <button
      class={["ui-button ui-outlined ui-small ui-round ui-reaction", { "ui-unused": item.count === 0 }]}
      type="submit"
      {name}
      value={item.value}
      aria-pressed={item.pressed}
      aria-label={item.label}
    >
      <span aria-hidden="true">{item.glyph}</span>
      {#if item.count > 0}<span aria-hidden="true">{item.count}</span>{/if}
    </button>
  {/each}
  <button
    class="ui-button ui-small ui-round ui-transparent ui-reactions-add"
    type="button"
    command="toggle-popover"
    commandfor={pickerId}
    aria-label={addLabel}
    title={addLabel}
  >
    <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24">
      <path
        fill="currentColor"
        d="M12 2a10 10 0 1 0 10 10h-2a8 8 0 1 1-8-8zm-3.5 6a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3m7 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3M7 14a5.5 5.5 0 0 0 10 0zM19 1v3h-3v2h3v3h2V6h3V4h-3V1z"
      />
    </svg>
  </button>
  </div>
  <Menu
    id={pickerId}
    orientation="horizontal"
    side="block-start"
    aria-label={addLabel}
    items={choices.map((choice) => ({
      label: choice.glyph,
      "aria-label": choice.label,
      type: "submit",
      name,
      value: choice.value,
    }))}
  />
  <span class="ui-sr-only" role="status">{status}</span>
</form>
