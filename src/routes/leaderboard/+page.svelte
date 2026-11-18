<!--
  Topplista: the top three on a podium (first in the middle), then everyone
  else as rows. Your own row sticks to the bottom of the screen until you
  scroll down to it, so you always see where you stand.
-->
<script lang="ts">
  import { List, ListItem } from "opui-css/svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { POINTS_CONFIG } from "#lib/config/points.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data } = $props()

  const medal = (rank: number) => ["🥇", "🥈", "🥉"][rank - 1] ?? ""
  const podium = $derived(data.rows.slice(0, 3))
  const rest = $derived(data.rows.slice(3))
  const isMe = (username: string) => username === data.user?.username
</script>

<svelte:head>
  <title>{m.leaderboard_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <h1>🏆 {m.leaderboard_title()}</h1>
  <p class="fh-muted">{m.leaderboard_intro()}</p>

  <ol class="fh-podium" aria-label={m.leaderboard_podium()}>
    {#each podium as row (row.username)}
      <li data-rank={row.rank} data-me={isMe(row.username) ? "" : undefined}>
        <span class="fh-podium-medal" aria-hidden="true">{medal(row.rank)}</span>
        <span class="ui-sr-only">{m.leaderboard_rank()} {row.rank}:</span>
        <UserAvatar name={row.displayName} size={row.rank === 1 ? "large" : "medium"} avatarKey={row.avatarKey} crown={row.isBirthdayPerson} />
        <a class="fh-name" href="/u/{row.username}">{row.displayName}</a>
        {#if isMe(row.username)}<span class="ui-sr-only">({m.leaderboard_you()})</span>{/if}
        <span class="fh-muted">
          {m.level_short({ number: row.number })}<span class="ui-sr-only">: {row.level[getLocale()]}</span>
          · {m.points_count({ count: row.points })}
        </span>
        <span class="fh-podium-step" aria-hidden="true">{row.rank}</span>
      </li>
    {/each}
  </ol>

  {#if rest.length}
    <!-- A ranking is ordered, so an <ol> from the first place below the
         podium. Each row still writes its place: ranks can tie. -->
    <List as="ol" start={rest[0].rank} bordered class="fh-leaderboard" aria-label={m.leaderboard_rest()}>
      {#each rest as row (row.username)}
        <ListItem
          href="/u/{row.username}"
          class={isMe(row.username) ? "fh-leaderboard-me" : undefined}
          description={m.level_line({ number: row.number, title: row.level[getLocale()] })}
        >
          {#snippet start()}
            <span class="fh-leaderboard-rank"><span class="ui-sr-only">{m.leaderboard_rank()}</span> {row.rank}</span>
            <UserAvatar name={row.displayName} size="small" avatarKey={row.avatarKey} crown={row.isBirthdayPerson} />
          {/snippet}
          {#snippet label()}
            {row.displayName}{#if isMe(row.username)} <span class="ui-sr-only">({m.leaderboard_you()})</span>{/if}
          {/snippet}
          {#snippet end()}
            <strong>{m.points_count({ count: row.points })}</strong>
          {/snippet}
        </ListItem>
      {/each}
    </List>
  {/if}

  <section class="ui-layout-column" aria-labelledby="levels-title">
    <h2 id="levels-title">{m.leaderboard_levels()}</h2>
    <ol class="fh-levels">
      {#each POINTS_CONFIG.levels as level, i (level.min)}
        <li><strong>{m.level_line({ number: i + 1, title: level[getLocale()] })}</strong> <span class="fh-muted">· {m.points_count({ count: level.min })}</span></li>
      {/each}
    </ol>
  </section>
</main>
