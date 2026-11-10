<!-- Member-written text: line breaks, links and @mentions as elements; never {@html}. -->
<script lang="ts">
  import { tokenize } from "#lib/domain/text.ts"

  let { text }: { text: string } = $props()
  const tokens = $derived(tokenize(text))
</script>

<p class="fh-rich-text">
  {#each tokens as token, i (i)}
    {#if token.type === "text"}{token.text}{:else if token.type === "break"}<br />{:else if token.type === "link"}<a
        href={token.href}
        rel="noopener noreferrer nofollow ugc"
        target="_blank">{token.text}</a
      >{:else}<a class="fh-mention fh-name" href="/u/{token.username}">{token.text}</a>{/if}
  {/each}
</p>
