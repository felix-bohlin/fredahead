<script lang="ts">
  import { moodEmoji, parseMood } from "#lib/domain/moods.ts"
  import { List, ListItem } from "opui-css/svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { POINTS_CONFIG } from "#lib/config/points.ts"
  import { levelFor } from "#lib/domain/points.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data } = $props()
</script>

<svelte:head>
  <title>{m.members_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <hgroup>
    <h1>{m.members_title()}</h1>
    <p class="fh-muted">{m.members_count({ count: data.members.length })}</p>
  </hgroup>
  <List bordered>
    {#each data.members as member (member.id)}
      <ListItem
        href="/u/{member.username}"
        label={member.displayName}
        description={member.status === "placeholder"
          ? m.members_not_here_yet()
          : [moodEmoji(parseMood(member.statusMood)), member.statusText ?? (member.statusMood ? null : `@${member.username}`)]
              .filter(Boolean)
              .join(" ")}
      >
        {#snippet start()}
          <UserAvatar name={member.displayName} size="small" avatarKey={member.avatarKey} crown={member.isBirthdayPerson} />
        {/snippet}
        {#snippet end()}
          {#if member.status === "active"}
            {@const level = levelFor(member.points, POINTS_CONFIG)}
            <span class="fh-muted">{m.level_line({ number: level.number, title: level.level[getLocale()] })}</span>
          {/if}
        {/snippet}
      </ListItem>
    {/each}
  </List>
</main>
