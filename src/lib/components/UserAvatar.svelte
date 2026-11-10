<!-- OPUI Avatar with initials (photos come with the photo pipeline) and the birthday crown. -->
<script lang="ts">
  import { Avatar, Badge } from "opui-css/svelte"
  import { m } from "#lib/paraglide/messages.js"

  let {
    name,
    href,
    crown = false,
    size = "medium",
  }: {
    name: string
    href?: string
    crown?: boolean
    size?: "x-small" | "small" | "medium" | "large"
  } = $props()

  const initials = $derived(
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join(""),
  )
</script>

{#snippet avatar()}
  <!-- OPUI's Avatar props are a union (link / button / div), so pick one. -->
  {#if href}
    <Avatar {href} {size} aria-label={name}>{initials}</Avatar>
  {:else}
    <Avatar {size}>{initials}</Avatar>
  {/if}
{/snippet}

{#if crown}
  <Badge label={m.birthday_crown()} hideLabel corner="start-end">
    {@render avatar()}
    {#snippet indicator()}👑{/snippet}
  </Badge>
{:else}
  {@render avatar()}
{/if}
