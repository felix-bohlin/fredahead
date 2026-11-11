<!--
  The keepsake book: a wall to print (or save as PDF from the print dialog),
  oldest greeting first, with photos and comments. Print styles drop
  everything but the book.
-->
<script lang="ts">
  import { Button } from "opui-css/svelte"
  import RichText from "#lib/components/RichText.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { mediaUrl } from "#lib/domain/images.ts"
  import { possessive } from "#lib/domain/names.ts"
  import { REACTIONS } from "#lib/domain/reactions.ts"
  import { formatDate, formatDay } from "#lib/format.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data } = $props()

  const locale = $derived(getLocale())
  const title = $derived(m.book_title({ owner: possessive(data.owner.displayName, locale) }))
  const day = (ms: number) => formatDay(new Date(ms).toISOString().slice(0, 10), locale)
  const span = $derived(
    data.posts.length
      ? m.book_span({ from: day(data.posts[0].createdAt), to: day(data.posts.at(-1)!.createdAt) })
      : "",
  )
  const photoCount = $derived(data.posts.reduce((sum, post) => sum + post.photos.length, 0))
  const glyphs = (counts: Partial<Record<string, number>> | null) =>
    REACTIONS.filter((reaction) => (counts?.[reaction.id] ?? 0) > 0)
      .map((reaction) => `${reaction.glyph} ${counts![reaction.id]}`)
      .join("  ")
</script>

<svelte:head>
  <title>{title} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main fh-main-wide ui-layout-column fh-book">
  <div class="fh-print-tools ui-layout-column">
    <p><a href="/u/{data.owner.username}">← {data.owner.displayName}</a></p>
    <p>{m.book_lead()}</p>
    <div>
      <Button variant="filled" color="primary" onclick={() => window.print()}>🖨️ {m.book_print()}</Button>
    </div>
  </div>

  <section class="fh-book-cover" aria-labelledby="book-title">
    <UserAvatar name={data.owner.displayName} size="large" avatarKey={data.owner.avatarKey} />
    <h1 id="book-title">{title}</h1>
    <p>{m.site_name()}</p>
    {#if span}<p class="fh-muted">{span}</p>{/if}
    <p class="fh-muted">{m.book_counts({ posts: data.posts.length, photos: photoCount })}</p>
  </section>

  {#if data.posts.length}
    <section aria-labelledby="book-wall">
      <h2 id="book-wall">{m.book_wall()}</h2>
      {#each data.posts as post (post.id)}
        <article class="fh-book-post">
          <p class="fh-book-meta">
            <strong>{post.authorStatus === "deleted" ? m.former_member() : post.authorName}</strong>
            <span class="fh-muted">· {formatDate(post.createdAt, locale)}</span>
          </p>
          <RichText text={post.body} />
          {#if post.photos.length}
            <div class="fh-book-photos">
              {#each post.photos as photo, i (photo.id)}
                <img
                  src={mediaUrl("photo", photo.key, "f")}
                  alt={m.post_photo_alt({ n: i + 1, count: post.photos.length })}
                  width={photo.width}
                  height={photo.height}
                />
              {/each}
            </div>
          {/if}
          {#if glyphs(post.reactionCounts)}<p class="fh-book-reactions">{glyphs(post.reactionCounts)}</p>{/if}
          {#if post.comments.length}
            <ul class="fh-book-comments">
              {#each post.comments as comment (comment.id)}
                <li><strong>{comment.authorName ?? m.former_member()}:</strong> {comment.body}</li>
              {/each}
            </ul>
          {/if}
        </article>
      {/each}
    </section>
  {:else}
    <p>{m.book_empty()}</p>
  {/if}
</main>
