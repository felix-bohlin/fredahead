<!--
  A post (timeline or wall): author, time, words, photos, and edit/delete for
  those allowed, in a "…" menu at the top right. The <article> id is the
  subject anchor (#s-<id>).
  Editing happens right here in the card; without JavaScript, "Edit" goes to
  the post's page and saving comes back to where you were.
-->
<script lang="ts">
  import { Button, Card, CardContent, CardHeader, Field, Menu } from "opui-css/svelte"
  import { tick } from "svelte"
  import { enhance } from "$app/forms"
  import { invalidateAll } from "$app/navigation"
  import { page } from "$app/state"
  import { mentionAutocomplete } from "#lib/client/mention-autocomplete.ts"
  import { once } from "#lib/client/once.ts"
  import { confirmToast, withToast } from "#lib/client/toast.ts"
  import Comments from "#lib/components/Comments.svelte"
  import Icon from "#lib/components/Icon.svelte"
  import Poll from "#lib/components/Poll.svelte"
  import PostPhotos from "#lib/components/PostPhotos.svelte"
  import ReactionBar from "#lib/components/ReactionBar.svelte"
  import RelativeTime from "#lib/components/RelativeTime.svelte"
  import RichText from "#lib/components/RichText.svelte"
  import Sentence, { slot } from "#lib/components/Sentence.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { POST_MAX } from "#lib/domain/feed.ts"
  import { possessive } from "#lib/domain/names.ts"
  import type { ReactionId } from "#lib/domain/reactions.ts"
  import type { CommentItem } from "#lib/server/services/comments.ts"
  import type { PollView } from "#lib/server/services/polls.ts"
  import { describedBy } from "#lib/field.ts"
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

  // Editing in place: the card swaps its words for a form, then back.
  let editing = $state(false)
  let problem = $state<string | null>(null)
  const uid = $props.id()
  const editId = `${uid}-edit`
  const card = () => document.getElementById(`s-${post.id}`)
  const problems: Record<string, () => string> = {
    empty: m.post_problem_empty,
    too_long: m.post_problem_too_long,
  }

  const menuId = $derived(`fh-post-menu-${post.id}`)

  // In the feed and on walls the comment field waits behind 💬, so a card
  // isn't half form. Without JavaScript it's always there (a <noscript>
  // style in the root layout). The post's own page shows it right away.
  let commenting = $state(false)
  const foldComments = $derived(showAllComments && !commenting)
  async function startCommenting() {
    commenting = true
    await tick()
    card()?.querySelector<HTMLTextAreaElement>(".fh-comment-form textarea")?.focus()
  }

  async function startEditing(event: MouseEvent) {
    event.preventDefault()
    problem = null
    editing = true
    await tick()
    const field = card()?.querySelector<HTMLTextAreaElement>(".fh-post-edit textarea")
    field?.focus()
    field?.setSelectionRange(field.value.length, field.value.length)
  }

  async function stopEditing() {
    editing = false
    problem = null
    await tick()
    card()?.querySelector<HTMLElement>(".fh-post-menu-button")?.focus()
  }
</script>

<Card as="article" variant="outlined" class="fh-post" id="s-{post.id}">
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
      {#if post.canEdit || post.canDelete}
        <Button
          type="button"
          class="fh-post-menu-button"
          size="small"
          variant="transparent"
          command="toggle-popover"
          commandfor={menuId}
          aria-label={m.post_more({ name })}
        >
          <Icon name="more" />
        </Button>
        <Menu
          id={menuId}
          align="end"
          items={[
            ...(post.canEdit
              ? [{
                  label: m.post_edit(),
                  href: `/s/${post.id}?edit=1&back=${encodeURIComponent(`${here}#s-${post.id}`)}`,
                  onclick: startEditing,
                }]
              : []),
            ...(post.canDelete
              ? [{
                  label: m.delete(),
                  type: "submit" as const,
                  form: `fh-post-delete-${post.id}`,
                  color: "critical" as const,
                }]
              : []),
          ]}
        />
        {#if post.canDelete}
          <!-- The menu's delete button submits this; it works without JavaScript. -->
          <form
            id="fh-post-delete-{post.id}"
            method="post"
            action={deleteAction ?? `/s/${post.id}?/delete`}
            hidden
            use:enhance={withToast(m.post_deleted, { confirm: m.post_delete_confirm })}
          >
            <input type="hidden" name="id" value={post.id} />
            <input type="hidden" name="back" value={here} />
          </form>
        {/if}
      {/if}
    </div>
  </CardHeader>
  <CardContent>
    {#if editing}
      <form
        method="post"
        action="/s/{post.id}?/edit"
        class="ui-form fh-composer fh-post-edit"
        use:enhance={once(() => async ({ result }) => {
          if (result.type === "redirect" || result.type === "success") {
            await invalidateAll()
            confirmToast(m.post_saved())
            await stopEditing()
            return
          }
          problem = result.type === "failure" ? String(result.data?.problem ?? "empty") : "empty"
          await tick()
          card()?.querySelector<HTMLTextAreaElement>(".fh-post-edit textarea")?.focus()
        })}
      >
        <input type="hidden" name="back" value="{here}#s-{post.id}" />
        <Field for={editId} label={m.post_edit_label()} endText={problem ? (problems[problem] ?? m.post_problem_empty)() : undefined}>
          <textarea
            id={editId}
            name="body"
            maxlength={POST_MAX}
            defaultValue={post.body}
            aria-invalid={problem ? "true" : undefined}
            aria-describedby={describedBy(editId, { "end-text": problem })}
            onkeydown={(event: KeyboardEvent) => {
              if (event.key === "Escape") {
                event.preventDefault()
                void stopEditing()
              }
            }}
            {@attach mentionAutocomplete()}
          ></textarea>
        </Field>
        <div class="ui-layout-row fh-composer-actions">
          <Button type="button" variant="outlined" onclick={stopEditing}>{m.cancel()}</Button>
          <Button type="submit" variant="filled" color="primary">{m.post_save()}</Button>
        </div>
      </form>
    {:else if post.body}<RichText text={post.body} />{/if}
    {#if post.photos.length}<PostPhotos photos={post.photos} />{/if}
    {#if post.poll}<Poll postId={post.id} question={post.body} poll={post.poll} {now} back="{here}#s-{post.id}" />{/if}
    <div class="fh-post-actions">
      {#if post.mine}
        <ReactionBar subjectId={post.id} counts={post.reactionCounts} mine={post.mine} back="{here}#s-{post.id}" />
      {/if}
      {#if post.mine && foldComments}
        <Button type="button" size="small" variant="transparent" class="fh-comment-toggle" onclick={startCommenting}>
          <span aria-hidden="true">💬{#if post.commentCount} {post.commentCount}{/if}</span>
          <span class="ui-sr-only">{#if post.commentCount}{m.comment_count({ count: post.commentCount })} · {/if}{m.comment_label()}</span>
        </Button>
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
        formHidden={foldComments}
      />
    {/if}
  </CardContent>
</Card>
