<script lang="ts">
  import { Button, Card, CardContent, List, ListItem, Select } from "opui-css/svelte"
  import RelativeTime from "#lib/components/RelativeTime.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import EmptyState from "#lib/opui-next/components/EmptyState/EmptyState.svelte"
  import { m } from "#lib/paraglide/messages.js"

  let { data } = $props()

  const excerpt = (text: string) => (text.length > 80 ? `${text.slice(0, 77).trimEnd()}…` : text)
</script>

<svelte:head>
  <title>{m.messages_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <h1>{m.messages_title()}</h1>

  {#if data.items.length}
    <List bordered>
      {#each data.items as conversation (`${conversation.type}-${conversation.id}`)}
        {#if conversation.type === "group"}
          <ListItem
            href="/groups/{conversation.id}"
            label={conversation.name}
            description="{m.group_badge({ count: conversation.members })} · {conversation.lastBody === null
              ? m.group_no_messages()
              : `${conversation.lastFromMe ? `${m.messages_you()} ` : conversation.lastSenderName ? `${conversation.lastSenderName}: ` : ''}${excerpt(conversation.lastBody)}`}"
            class={conversation.unread ? "fh-unread" : undefined}
          >
            {#snippet start()}
              <UserAvatar name={conversation.name} size="small" avatarKey={null} />
            {/snippet}
            {#snippet end()}
              <span class="fh-muted"><RelativeTime time={conversation.updatedAt} now={data.now} /></span>
              {#if conversation.unread}<span class="fh-dot" title={m.messages_unread()}><span class="ui-sr-only">{m.messages_unread()}</span></span>{/if}
            {/snippet}
          </ListItem>
        {:else}
        <ListItem
          href="/messages/{conversation.other.username}"
          label={conversation.other.displayName}
          description="{conversation.lastFromMe ? `${m.messages_you()} ` : ''}{excerpt(conversation.lastBody)}"
          class={conversation.unread ? "fh-unread" : undefined}
        >
          {#snippet start()}
            <UserAvatar name={conversation.other.displayName} size="small" avatarKey={conversation.other.avatarKey} />
          {/snippet}
          {#snippet end()}
            <span class="fh-muted"><RelativeTime time={conversation.updatedAt} now={data.now} /></span>
            {#if conversation.unread}<span class="fh-dot" title={m.messages_unread()}><span class="ui-sr-only">{m.messages_unread()}</span></span>{/if}
          {/snippet}
        </ListItem>
        {/if}
      {/each}
    </List>
  {:else}
    <EmptyState label={m.messages_empty()} description={m.messages_empty_hint()}>
      {#snippet icon()}💬{/snippet}
    </EmptyState>
  {/if}

  <Card as="section" variant="outlined" aria-labelledby="new-message-title">
    <CardContent>
      <h2 id="new-message-title">{m.messages_new()}</h2>
      <form method="get" class="ui-form fh-composer fh-status-form">
        <Select
          label={m.messages_to()}
          name="to"
          required
          items={[{ value: "", label: "–" }, ...data.people.map((person) => ({ value: person.username, label: person.displayName }))]}
        />
        <Button type="submit" variant="outlined">{m.messages_open()}</Button>
      </form>
      <p>{m.group_or()} <a href="/groups/new">{m.group_new_link()} →</a></p>
    </CardContent>
  </Card>
</main>
