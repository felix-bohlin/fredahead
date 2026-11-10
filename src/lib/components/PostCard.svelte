<!--
  A post (timeline or wall): author, time, words, photos, and edit/delete for
  those allowed. The <article> id is the subject anchor (#s-<id>).
-->
<script lang="ts">
  import { Button, Card, CardContent, CardHeader } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { page } from "$app/state"
  import { withToast } from "#lib/client/toast.ts"
  import Comments from "#lib/components/Comments.svelte"
  import Poll from "#lib/components/Poll.svelte"
  import PostPhotos from "#lib/components/PostPhotos.svelte"
  import ReactionBar from "#lib/components/ReactionBar.svelte"
  import RelativeTime from "#lib/components/RelativeTime.svelte"
  import RichText from "#lib/components/RichText.svelte"
  import Sentence, { slot } from "#lib/components/Sentence.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { possessive } from "#lib/domain/names.ts"
  import type { ReactionId } from "#lib/domain/reactions.ts"
  import type { CommentItem } from "#lib/server/services/comments.ts"
  import type { PollView } from "#lib/server/services/polls.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  export type CardPost = {
    id: number
    body: string
    createdAt: number
    editedAt: number | null
    author: {
      username: string
      displayName: string
      status: string
      avatarKey: string | null
      isBirthdayPerson?: boolean
    }
    wallOwner?: { username: string; displayName: string } | null
    photos: { id: number; key: string; width: number; height: number }[]
    /** Polls: options, results and the viewer's vote. */
    poll?: PollView | null
    canEdit: boolean
    canDelete: boolean
    /** Reactions and comments, when the page loaded them. */
    reactionCounts?: Partial<Record<string, number>>
    mine?: ReactionId[]
    commentCount?: number
    comments?: CommentItem[]
  }

  let {
    post,
    now,
    showWall = false,
    deleteAction,
    showAllComments = true,
    headingLevel = 3,
  }: {
    post: CardPost
    now: number
    /** Say whose wall it's on (for wall posts shown outside that wall). */
    showWall?: boolean
    /** Form action for deleting; defaults to the post page's. */
    deleteAction?: string
    /** Link to the post page when only the latest comments are shown. */
    showAllComments?: boolean
    /** The author line's heading level: under the page's h1 (2) or a section's h2 (3). */
    headingLevel?: 2 | 3
  } = $props()

  // Forms come back here (no JavaScript) or refresh in place (with it).
  const here = $derived(page.url.pathname + page.url.search)

  const gone = $derived(post.author.status === "deleted")
  const name = $derived(gone ? m.former_member() : post.author.displayName)

</script>

<Card as="article" variant="outlined" density="dense" id="s-{post.id}">
  <CardHeader as="header">
    <div class="ui-layout-row ui-small">
      <UserAvatar
        {name}
        size="small"
        avatarKey={gone ? null : post.author.avatarKey}
        crown={post.author.isBirthdayPerson}
        href={gone ? undefined : `/u/${post.author.username}`}
        decorative
      />
      <hgroup>
        <svelte:element this={`h${headingLevel}`} class="fh-post-author">
          {#if gone}{name}{:else}<a class="fh-name" href="/u/{post.author.username}">{name}</a>{/if}
          {#if showWall && post.wallOwner}
            <span class="fh-post-wall">
              <Sentence
                text={m.post_on_wall({ owner: slot("owner") })}
                links={{ owner: { href: `/u/${post.wallOwner.username}`, label: possessive(post.wallOwner.displayName, getLocale()), name: true } }}
              />
            </span>
          {/if}
        </svelte:element>
        <p class="fh-muted">
          <a class="fh-post-time" href="/s/{post.id}"><RelativeTime time={post.createdAt} {now} /></a>
          {#if post.editedAt}· {m.post_edited()}{/if}
        </p>
      </hgroup>
    </div>
  </CardHeader>
  <CardContent>
    {#if post.body}<RichText text={post.body} />{/if}
    {#if post.photos.length}<PostPhotos photos={post.photos} />{/if}
    {#if post.poll}<Poll postId={post.id} question={post.body} poll={post.poll} {now} back="{here}#s-{post.id}" />{/if}
    <div class="fh-post-actions">
      {#if post.mine}
        <ReactionBar subjectId={post.id} counts={post.reactionCounts} mine={post.mine} back="{here}#s-{post.id}" />
      {/if}
      {#if post.canEdit || post.canDelete}
        <div class="ui-layout-row ui-small fh-post-tools">
          {#if post.canEdit}
            <Button href="/s/{post.id}?edit=1" size="x-small" variant="transparent">{m.post_edit()}<span class="ui-sr-only"> {m.post_by({ name })}</span></Button>
          {/if}
          {#if post.canDelete}
            <form method="post" action={deleteAction ?? `/s/${post.id}?/delete`} use:enhance={withToast(m.post_deleted, { confirm: m.post_delete_confirm })}>
              <input type="hidden" name="id" value={post.id} />
              <input type="hidden" name="back" value={here} />
              <!-- The visible word first (it's what speech users say), then whose. -->
              <Button type="submit" size="x-small" variant="transparent">{m.delete()}<span class="ui-sr-only"> {m.post_by({ name })}</span></Button>
            </form>
          {/if}
        </div>
      {/if}
    </div>
    {#if post.mine}
      <Comments
        parentId={post.id}
        comments={post.comments ?? []}
        total={post.commentCount ?? 0}
        {now}
        back="{here}#s-{post.id}"
        showAllHref={showAllComments ? `/s/${post.id}` : undefined}
      />
    {/if}
  </CardContent>
</Card>
