<script lang="ts">
  import { List, ListItem } from "opui-css/svelte"
  import { REACTIONS } from "#lib/domain/reactions.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data } = $props()
  const nameOf = (id: string) => REACTIONS.find((r) => r.id === id)?.[getLocale()] ?? id
</script>

<svelte:head>
  <title>{m.reactions_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <p><a href={data.back}>← {m.reactions_back()}</a></p>
  <h1>{m.reactions_title()}</h1>
  {#each data.groups as group (group.id)}
    <section class="ui-layout-column" aria-label={nameOf(group.id)}>
      <h2><span aria-hidden="true">{group.glyph}</span> {nameOf(group.id)} · {group.people.length}</h2>
      <List variant="transparent">
        {#each group.people as person (person.username)}
          {#if person.status === "deleted"}
            <ListItem label={m.former_member()} />
          {:else}
            <ListItem href="/u/{person.username}" label={person.displayName} />
          {/if}
        {/each}
      </List>
    </section>
  {:else}
    <p class="fh-muted">{m.reactions_none()}</p>
  {/each}
</main>
