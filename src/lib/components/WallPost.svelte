<script lang="ts">
  import { Button, Card, CardContent, CardHeader } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import RelativeTime from "#lib/components/RelativeTime.svelte"
  import RichText from "#lib/components/RichText.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { m } from "#lib/paraglide/messages.js"

  let {
    post,
    now,
    canDelete,
  }: {
    post: {
      id: number
      body: string
      createdAt: number
      authorUsername: string
      authorName: string
      authorStatus: string
      authorAvatar: string | null
    }
    now: number
    canDelete: boolean
  } = $props()

  const gone = $derived(post.authorStatus === "deleted")
  const name = $derived(gone ? m.former_member() : post.authorName)
</script>

<Card as="article" variant="outlined" density="dense" id="s-{post.id}">
  <CardHeader as="header">
    <div class="ui-layout-row ui-small">
      <UserAvatar {name} size="small" avatarKey={gone ? null : post.authorAvatar} href={gone ? undefined : `/u/${post.authorUsername}`} />
      <hgroup>
        <h3 class="fh-post-author">
          {#if gone}{name}{:else}<a href="/u/{post.authorUsername}">{name}</a>{/if}
        </h3>
        <p class="fh-muted"><RelativeTime time={post.createdAt} {now} /></p>
      </hgroup>
    </div>
  </CardHeader>
  <CardContent>
    <RichText text={post.body} />
    {#if canDelete}
      <form method="post" action="?/deletePost" use:enhance>
        <input type="hidden" name="id" value={post.id} />
        <Button type="submit" size="x-small" variant="transparent">{m.delete()}</Button>
      </form>
    {/if}
  </CardContent>
</Card>
