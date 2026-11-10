<!--
  A translated sentence with links in it ("Anna wrote on Erik's wall").
  Messages get `slot("actor")` markers as their inputs; this swaps each
  marker for a link (or bold text), so word order stays the translation's.
  A link to a person (`name: true`) reads as a bold name, not underlined text.
-->
<script lang="ts" module>
  const MARK = "⁣"
  export const slot = (name: string) => `${MARK}${name}${MARK}`
</script>

<script lang="ts">
  let {
    text,
    links,
  }: {
    text: string
    links: Record<string, { href?: string; label: string; name?: boolean }>
  } = $props()

  const parts = $derived(text.split(MARK))
</script>

{#each parts as part, i (i)}{#if i % 2 === 0}{part}{:else}{@const link = links[part]}{#if link?.href}<a
        class={link.name ? "fh-name" : undefined}
        href={link.href}>{link.label}</a
      >{:else}<strong>{link?.label ?? part}</strong>{/if}{/if}{/each}
