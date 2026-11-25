<!--
  Everyone, A to Z: search by name (live, or ?q= without JavaScript), the
  next two weeks' birthdays on top, and Bjud in right there.
-->
<script lang="ts">
  import { moodEmoji, parseMood } from "#lib/domain/moods.ts"
  import { Button, Chip, Field, List, ListItem } from "opui-css/svelte"
  import { page } from "$app/state"
  import Icon from "#lib/components/Icon.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { POINTS_CONFIG } from "#lib/config/points.ts"
  import { levelFor } from "#lib/domain/points.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data } = $props()

  let query = $state(page.url.searchParams.get("q") ?? "")

  const needle = $derived(query.trim().toLocaleLowerCase())
  const shown = $derived(
    needle
      ? data.members.filter((member) =>
          [member.displayName, member.username].some((name) => name.toLocaleLowerCase().includes(needle)),
        )
      : data.members,
  )

  const when = (days: number) =>
    days === 0
      ? m.members_birthday_today()
      : days === 1
        ? m.members_birthday_tomorrow()
        : m.members_birthday_in({ count: days })
</script>

<svelte:head>
  <title>{m.members_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <div class="fh-members-head">
    <hgroup>
      <h1>{m.members_title()}</h1>
      <p class="fh-muted">{m.members_count({ count: data.members.length })}</p>
    </hgroup>
    <Button href="/invites" size="small" variant="tonal">
      <Icon name="invite" /><span class="ui-text">{m.nav_invites()}</span>
    </Button>
  </div>

  <!-- Live as you type; without JavaScript, Enter sends ?q=. -->
  <form method="get" role="search" onsubmit={(event) => event.preventDefault()}>
    <Field for="members-search" label={m.members_search()} hideLabel>
      <input id="members-search" placeholder={m.members_search()} type="search" name="q" autocomplete="off" bind:value={query} />
    </Field>
  </form>
  <p class="ui-sr-only" role="status">{needle ? m.group_search_count({ count: shown.length }) : ""}</p>

  {#if !needle && data.birthdays.length}
    <section class="fh-birthdays" aria-labelledby="fh-birthdays-title">
      <h2 id="fh-birthdays-title">{m.members_birthdays()}</h2>
      <ul>
        {#each data.birthdays as person (person.username)}
          <li>
            <a href="/u/{person.username}">
              <UserAvatar name={person.displayName} size="small" avatarKey={person.avatarKey} />
              <span><strong>{person.displayName}</strong> <span class="fh-muted">{when(person.days)}</span></span>
            </a>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if shown.length}
    <List bordered>
      {#each shown as member (member.id)}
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
              <Chip as="span" size="x-small" title={level.level[getLocale()]}>
                {#snippet label()}{m.level_short({ number: level.number })}<span class="ui-sr-only">: {level.level[getLocale()]}</span>{/snippet}
              </Chip>
            {/if}
          {/snippet}
        </ListItem>
      {/each}
    </List>
  {:else}
    <p class="fh-muted">{m.members_no_match()}</p>
  {/if}
</main>
