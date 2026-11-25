<!--
  Comments under a post or photo: the list (each with reactions and delete for
  those allowed), an optional "show all" link, and the form to write one.
  Everything posts to /s/<id> and comes back, so it works without JavaScript.
  With it, a new comment shows at once (marked as sending) and the page data
  refreshes in the background; if saving fails, the text goes back in the field.
-->
<script lang="ts">
  import { Button, Field } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { page } from "$app/state"
  import { untrack } from "svelte"
  import { mentionAutocomplete } from "#lib/client/mention-autocomplete.ts"
  import { once } from "#lib/client/once.ts"
  import { invalidateAll } from "$app/navigation"
  import Icon from "#lib/components/Icon.svelte"
  import ReactionBar from "#lib/components/ReactionBar.svelte"
  import RelativeTime from "#lib/components/RelativeTime.svelte"
  import RichText from "#lib/components/RichText.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { withToast } from "#lib/client/toast.ts"
  import type { ReactionId } from "#lib/domain/reactions.ts"
  import { describedBy } from "#lib/field.ts"
  import { m } from "#lib/paraglide/messages.js"

  type Comment = {
    id: number
    body: string
    createdAt: number
    author: { username: string; displayName: string; status: string; avatarKey: string | null }
    reactionCounts: Partial<Record<string, number>>
    mine: ReactionId[]
    canDelete: boolean
  }

  let {
    parentId,
    comments,
    total,
    now,
    back,
    showAllHref,
    formHidden = false,
  }: {
    parentId: number
    comments: Comment[]
    /** All comments on the parent (the list may show only the latest). */
    total: number
    now: number
    back: string
    showAllHref?: string
    /** The field waits behind the post's 💬 button (feed and walls). */
    formHidden?: boolean
  } = $props()

  let problem = $state<string | null>(null)
  const problemText = $derived(
    problem === "too_long" ? m.comment_problem_too_long() : problem ? m.comment_problem_empty() : undefined,
  )
  const uid = $props.id()
  const bodyId = `${uid}-body`

  // Comments written here that the server data doesn't have yet. Saved ones
  // go once fresh comments arrive; one that fails is taken back out.
  type Pending = { key: number; body: string; createdAt: number; saved: boolean }
  let pending = $state<Pending[]>([])
  let nextKey = 0
  $effect.pre(() => {
    void comments
    // untrack: this reads `pending` too, and must rerun only for `comments`.
    untrack(() => (pending = pending.filter((each) => !each.saved)))
  })
  const me = $derived(page.data.user as { username: string; displayName: string; avatarKey: string | null } | null)
</script>

<!-- No aria-label: a named section is a landmark, and a feed would list one per post. -->
<!-- Nothing to show yet and the field folded away: no empty, ruled-off area. -->
<section class={["fh-comments", formHidden && !comments.length && !pending.length && "fh-comments-empty"]}>
  {#if showAllHref && total > comments.length}
    <a class="fh-muted" href={showAllHref}>{m.comments_show_all({ count: total })}</a>
  {/if}
  {#if comments.length || pending.length}
    <ol class="fh-comment-list">
      {#each comments as comment (comment.id)}
        {@const gone = comment.author.status === "deleted"}
        {@const name = gone ? m.former_member() : comment.author.displayName}
        <li id="s-{comment.id}" class="fh-comment">
          <UserAvatar {name} size="x-small" avatarKey={gone ? null : comment.author.avatarKey} href={gone ? undefined : `/u/${comment.author.username}`} decorative />
          <div class="fh-comment-body">
            <!-- Delete sits up by the name, away from the reaction button below. -->
            <div class="fh-comment-head">
              <p class="fh-comment-meta">
                {#if gone}<strong>{name}</strong>{:else}<a class="fh-name" href="/u/{comment.author.username}">{name}</a>{/if}
                <span class="fh-muted">· <RelativeTime time={comment.createdAt} {now} /></span>
              </p>
              {#if comment.canDelete}
                <form
                  method="post"
                  action="/s/{comment.id}?/delete"
                  use:enhance={withToast(m.comment_deleted, { confirm: m.comment_delete_confirm })}
                >
                  <input type="hidden" name="back" value={back} />
                  <Button type="submit" size="x-small" variant="transparent">{m.delete()}<span class="ui-sr-only"> {m.comment_by({ name })}</span></Button>
                </form>
              {/if}
            </div>
            <RichText text={comment.body} />
            <ReactionBar subjectId={comment.id} counts={comment.reactionCounts} mine={comment.mine} {back} />
          </div>
        </li>
      {/each}
      {#if me}
        {#each pending as each (each.key)}
          <li class="fh-comment fh-comment-pending" aria-busy={!each.saved}>
            <UserAvatar name={me.displayName} size="x-small" avatarKey={me.avatarKey} decorative />
            <div class="fh-comment-body">
              <div class="fh-comment-head">
                <p class="fh-comment-meta">
                  <a class="fh-name" href="/u/{me.username}">{me.displayName}</a>
                  <span class="fh-muted">· <RelativeTime time={each.createdAt} now={each.createdAt} /></span>
                </p>
              </div>
              <RichText text={each.body} />
            </div>
          </li>
        {/each}
      {/if}
    </ol>
  {/if}
  <form
    method="post"
    action="/s/{parentId}?/comment"
    class={["ui-form fh-composer fh-comment-form", formHidden && "fh-comment-form-folded"]}
    use:enhance={once(({ formElement, formData }) => {
      // Shown at once, before the server has it.
      const body = String(formData.get("body") ?? "")
      const key = nextKey++
      if (me && body.trim()) {
        pending = [...pending, { key, body: body.trim(), createdAt: Date.now(), saved: false }]
        formElement.reset()
      }
      return async ({ result, update }) => {
        if (result.type === "redirect") {
          // Back to this page: refresh in place (no jump to the top), in the background.
          problem = null
          pending = pending.map((each) => (each.key === key ? { ...each, saved: true } : each))
          void invalidateAll()
          return
        }
        // Not saved: take it back out and give the text back.
        pending = pending.filter((each) => each.key !== key)
        const field = formElement.elements.namedItem("body")
        if (field instanceof HTMLTextAreaElement && !field.value) field.value = body
        problem = result.type === "failure" ? String(result.data?.problem ?? "empty") : null
        await update({ reset: false })
      }
    })}
  >
    <input type="hidden" name="back" value={back} />
    <!-- Send inside the field's end part; the hidden label names the field alone. -->
    <Field
      for={bodyId}
      label={m.comment_label()}
      hideLabel
      endText={problemText}
    >
      <textarea
        id={bodyId}
        placeholder={m.comment_label()}
        name="body"
        maxlength={1000}
        rows={1}
        required
        aria-invalid={problem ? "true" : undefined}
        aria-describedby={describedBy(bodyId, { end: true, "end-text": problemText })}
        {@attach mentionAutocomplete()}
      ></textarea>
      {#snippet end()}
        <Button type="submit" variant="filled" color="primary" round aria-label={m.comment_send()} title={m.comment_send()}>
          <Icon name="send" />
        </Button>
      {/snippet}
    </Field>
  </form>
</section>
