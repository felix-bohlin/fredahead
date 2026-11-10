<!--
  Who reacted, one group per reaction: the "who reacted?" page and the drawer
  a long press opens show the same list.
-->
<script lang="ts">
  import { List, ListItem } from "opui-css/svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { REACTIONS } from "#lib/domain/reactions.ts"
  import type { ReactorGroup } from "#lib/server/services/reactions.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let {
    groups,
    heading = "h2",
  }: {
    groups: ReactorGroup[]
    /** The level of each group's heading, under the page's or the drawer's title. */
    heading?: "h2" | "h3"
  } = $props()

  const nameOf = (id: string) => REACTIONS.find((r) => r.id === id)?.[getLocale()] ?? id
</script>

{#each groups as group (group.id)}
  <section class="fh-reactor-group" aria-label={nameOf(group.id)}>
    <svelte:element this={heading} class="fh-reactor-heading">
      <span aria-hidden="true">{group.glyph}</span>
      {nameOf(group.id)} · {group.people.length}
    </svelte:element>
    <List variant="transparent" flush dense>
      {#each group.people as person (person.username)}
        {#if person.status === "deleted"}
          <ListItem label={m.former_member()}>
            {#snippet start()}<UserAvatar name={m.former_member()} size="x-small" />{/snippet}
          </ListItem>
        {:else}
          <ListItem href="/u/{person.username}" label={person.displayName}>
            {#snippet start()}<UserAvatar name={person.displayName} size="x-small" avatarKey={person.avatarKey} />{/snippet}
          </ListItem>
        {/if}
      {/each}
    </List>
  </section>
{:else}
  <p class="fh-muted">{m.reactions_none()}</p>
{/each}
