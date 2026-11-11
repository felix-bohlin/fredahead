<script lang="ts">
  import { Button, Textarea } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { mentionAutocomplete } from "#lib/client/mention-autocomplete.ts"
  import PostCard from "#lib/components/PostCard.svelte"
  import { withToast } from "#lib/client/toast.ts"
  import { POST_MAX } from "#lib/domain/feed.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { data, form } = $props()

  const post = $derived(data.post)
  const problems: Record<string, () => string> = {
    empty: m.post_problem_empty,
    too_long: m.post_problem_too_long,
  }
  const problem = $derived(form?.problem ? problems[form.problem]?.() : undefined)
</script>

<svelte:head>
  <title>{m.post_title({ name: post.author.displayName })} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <p><a href="/">← {m.post_back()}</a></p>
  <h1 class="ui-sr-only">{m.post_title({ name: post.author.displayName })}</h1>

  {#if data.editing}
    <form method="post" action="?/edit" class="ui-form fh-composer" use:enhance={withToast(m.post_saved, { reset: false })}>
      <input type="hidden" name="back" value={data.back} />
      <Textarea
        label={m.post_edit_label()}
        name="body"
        maxlength={POST_MAX}
        value={form?.body ?? post.body}
        error={!!problem}
        endText={problem}
        {@attach mentionAutocomplete()}
      />
      <div class="ui-layout-row fh-composer-actions">
        <Button href={data.back} variant="outlined">{m.cancel()}</Button>
        <Button type="submit" variant="filled" color="primary">{m.post_save()}</Button>
      </div>
    </form>
  {:else}
    <PostCard {post} now={data.now} showWall showAllComments={false} headingLevel={2} />
  {/if}
</main>
