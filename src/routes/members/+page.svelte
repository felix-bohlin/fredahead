<script lang="ts">
  import { List, ListItem } from "opui-css/svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { m } from "#lib/paraglide/messages.js"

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
          : (member.statusText ?? `@${member.username}`)}
      >
        {#snippet start()}
          <UserAvatar name={member.displayName} size="small" avatarKey={member.avatarKey} crown={member.isBirthdayPerson} />
        {/snippet}
      </ListItem>
    {/each}
  </List>
</main>
