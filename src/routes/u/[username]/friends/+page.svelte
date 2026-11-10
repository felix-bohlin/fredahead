<script lang="ts">
  import { List, ListItem } from "opui-css/svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { possessive } from "#lib/domain/names.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data } = $props()
  const title = $derived(m.friends_page_title({ owner: possessive(data.profile.displayName, getLocale()) }))
</script>

<svelte:head>
  <title>{title} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <p><a href="/u/{data.profile.username}">← {data.profile.displayName}</a></p>
  <h1>{title}</h1>
  {#if data.friends.length}
    <List variant="transparent">
      {#each data.friends as friend (friend.id)}
        <ListItem href="/u/{friend.username}" label={friend.displayName} description="@{friend.username}">
          {#snippet start()}
            <UserAvatar name={friend.displayName} size="small" avatarKey={friend.avatarKey} crown={friend.isBirthdayPerson} />
          {/snippet}
        </ListItem>
      {/each}
    </List>
  {:else}
    <p class="fh-muted">{m.friends_none()}</p>
  {/if}
</main>
