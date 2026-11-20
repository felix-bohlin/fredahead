<!-- OPUI Avatar: the profile picture, or initials, plus the birthday crown. -->
<script lang="ts">
  import { initials as nameInitials } from "#lib/domain/names.ts"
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

  const initials = $derived(nameInitials(name))
  // Thumbnails are 128 px; the large profile avatar uses the 512 px picture.
  const src = $derived(
    avatarKey ? mediaUrl("avatar", avatarKey, size === "large" ? "f" : "t") : undefined,
  )
</script>

{#snippet avatar()}
  <!-- `label` is the photo's alt, or visually hidden text after initials
       that are hidden from screen readers, so a link's name never has to
       contain the initials ("label in name", WCAG 2.5.3). -->
  {#if href}
    <Avatar {href} {size} {src} label={name} {...hidden}>{#if !src}{initials}{/if}</Avatar>
  {:else}
    <Avatar {size} {src} label={name}>{#if !src}{initials}{/if}</Avatar>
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
