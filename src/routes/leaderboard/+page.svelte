<script lang="ts">
  import { Table } from "opui-css/svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { POINTS_CONFIG } from "#lib/config/points.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data } = $props()

  const medal = (rank: number) => ["🥇", "🥈", "🥉"][rank - 1] ?? ""
</script>

<svelte:head>
  <title>{m.leaderboard_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <h1>🏆 {m.leaderboard_title()}</h1>
  <p class="fh-muted">{m.leaderboard_intro()}</p>

  <Table class="fh-leaderboard">
    <thead>
      <tr>
        <th scope="col">{m.leaderboard_rank()}</th>
        <th scope="col">{m.leaderboard_member()}</th>
        <th scope="col">{m.leaderboard_level()}</th>
        <th scope="col" class="ui-numeric">{m.leaderboard_points()}</th>
      </tr>
    </thead>
    <tbody>
      {#each data.rows as row (row.username)}
        <tr aria-current={row.username === data.user?.username ? "true" : undefined}>
          <td>{row.rank}. <span aria-hidden="true">{medal(row.rank)}</span></td>
          <td>
            <span class="fh-leaderboard-member">
              <UserAvatar name={row.displayName} size="x-small" avatarKey={row.avatarKey} crown={row.isBirthdayPerson} />
              <a class="fh-name" href="/u/{row.username}">{row.displayName}</a>
            </span>
          </td>
          <td>{m.level_line({ number: row.number, title: row.level[getLocale()] })}</td>
          <td class="ui-numeric">{row.points}</td>
        </tr>
      {/each}
    </tbody>
  </Table>

  <section class="ui-layout-column" aria-labelledby="levels-title">
    <h2 id="levels-title">{m.leaderboard_levels()}</h2>
    <ol class="fh-levels">
      {#each POINTS_CONFIG.levels as level, i (level.min)}
        <li><strong>{m.level_line({ number: i + 1, title: level[getLocale()] })}</strong> <span class="fh-muted">· {m.points_count({ count: level.min })}</span></li>
      {/each}
    </ol>
  </section>
</main>
