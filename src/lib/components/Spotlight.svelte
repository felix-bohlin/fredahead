<!--
  "I rampljuset": a strip of random members' pictures on the start page,
  edge to edge like the old portals' photo rows. A new handful each visit,
  so with ~50 friends everyone gets their moment. Each one links to the
  profile; the name shows under the picture on hover and focus.
-->
<script lang="ts">
  import MoodBadge from "#lib/components/MoodBadge.svelte"
  import { mediaUrl } from "#lib/domain/images.ts"
  import { parseMood } from "#lib/domain/moods.ts"
  import { m } from "#lib/paraglide/messages.js"

  let {
    people,
  }: {
    people: {
      id: number
      username: string
      displayName: string
      avatarKey: string | null
      statusMood: string | null
    }[]
  } = $props()

  const initials = (name: string) =>
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("")
</script>

{#if people.length}
  <section class="fh-spotlight" aria-labelledby="fh-spotlight-title">
    <h2 id="fh-spotlight-title">{m.spotlight_title()}</h2>
    <ul>
      {#each people as person (person.id)}
        {@const mood = parseMood(person.statusMood)}
        <li>
          <a href="/u/{person.username}">
            {#if person.avatarKey}
              <img src={mediaUrl("avatar", person.avatarKey, "t")} alt="" loading="lazy" />
            {:else}
              <span class="fh-spotlight-initials" aria-hidden="true">{initials(person.displayName)}</span>
            {/if}
            <span class="fh-spotlight-name">{person.displayName}</span>
          </a>
          {#if mood}<span class="fh-spotlight-mood"><MoodBadge {mood} /></span>{/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}
