<!-- OPUI Avatar: the profile picture, or initials, plus the birthday crown. -->
<script lang="ts">
  import { Avatar, Badge } from "opui-css/svelte"
  import { mediaUrl } from "#lib/domain/images.ts"
  import { m } from "#lib/paraglide/messages.js"

  let {
    name,
    href,
    avatarKey = null,
    crown = false,
    size = "medium",
    decorative = false,
  }: {
    name: string
    href?: string
    avatarKey?: string | null
    crown?: boolean
    size?: "x-small" | "small" | "medium" | "large"
    /**
     * The link repeats a name link right next to it: keep it for the mouse,
     * out of the tab order and the screen reader's list of links.
     */
    decorative?: boolean
  } = $props()
  const hidden = $derived(decorative ? { tabindex: -1, "aria-hidden": "true" as const } : {})

  const initials = $derived(
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join(""),
  )
  // Thumbnails are 128 px; the large profile avatar uses the 512 px picture.
  const src = $derived(
    avatarKey ? mediaUrl("avatar", avatarKey, size === "large" ? "f" : "t") : undefined,
  )
</script>

{#snippet avatar()}
  <!-- OPUI's Avatar props are unions (div / link / button, and src only with
       alt), so each combination gets its own branch. -->
  {#if href && src}
    <Avatar {href} {size} {src} alt="" aria-label={name} {...hidden} />
  {:else if href}
    <!-- Hidden text, not aria-label: the name must contain the visible
         initials otherwise ("label in name", WCAG 2.5.3). -->
    <Avatar {href} {size} {...hidden}><span aria-hidden="true">{initials}</span><span class="ui-sr-only">{name}</span></Avatar>
  {:else if src}
    <Avatar {size} {src} alt={name} />
  {:else}
    <Avatar {size}>{initials}</Avatar>
  {/if}
{/snippet}

{#if crown}
  <Badge class="fh-crown" label={m.birthday_crown()} hideLabel corner="start-end">
    {@render avatar()}
    {#snippet indicator()}👑{/snippet}
  </Badge>
{:else}
  {@render avatar()}
{/if}
