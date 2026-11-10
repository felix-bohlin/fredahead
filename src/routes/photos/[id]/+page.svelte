<script lang="ts">
  import { Button, Textarea } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { withToast } from "#lib/client/toast.ts"
  import Comments from "#lib/components/Comments.svelte"
  import ReactionBar from "#lib/components/ReactionBar.svelte"
  import RelativeTime from "#lib/components/RelativeTime.svelte"
  import RichText from "#lib/components/RichText.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { mediaUrl } from "#lib/domain/images.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { data, form } = $props()

  const photo = $derived(data.photo)
  const albumTitle = $derived(photo.albumTitle ?? m.albums_title())

</script>

<svelte:head>
  <title>{m.photo_title({ album: albumTitle })} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main fh-main-wide ui-layout-column">
  <nav class="ui-layout-row fh-photo-nav" aria-label={m.photo_title({ album: albumTitle })}>
    {#if photo.albumId}
      <a href="/albums/{photo.albumId}">← {albumTitle}</a>
    {/if}
    <span class="ui-layout-row ui-small">
      {#if photo.newer}
        <Button href="/photos/{photo.newer}" size="small" variant="outlined" rel="prev">{m.photo_newer()}</Button>
      {/if}
      {#if photo.older}
        <Button href="/photos/{photo.older}" size="small" variant="outlined" rel="next">{m.photo_older()}</Button>
      {/if}
    </span>
  </nav>

  <figure class="fh-photo">
    <a href={mediaUrl("photo", photo.key, "f")} aria-label={m.photo_open_full()}>
      <img
        src={mediaUrl("photo", photo.key, "f")}
        alt={photo.caption ?? m.photo_alt({ name: photo.uploaderName })}
        width={photo.width}
        height={photo.height}
      />
    </a>
    {#if photo.caption}
      <figcaption><RichText text={photo.caption} /></figcaption>
    {/if}
  </figure>

  <ReactionBar subjectId={photo.id} counts={photo.reactionCounts} mine={data.mine} back="/photos/{photo.id}" />

  <div class="ui-layout-row ui-small">
    <UserAvatar name={photo.uploaderName} size="small" avatarKey={photo.uploaderAvatar} href="/u/{photo.uploaderUsername}" />
    <p>
      {m.photo_by()} <a class="fh-name" href="/u/{photo.uploaderUsername}">{photo.uploaderName}</a>
      · <RelativeTime time={photo.createdAt} now={data.now} />
    </p>
  </div>

  {#if data.canEdit}
    <form method="post" action="?/caption" class="ui-form fh-composer" use:enhance={withToast(m.photo_caption_saved, { reset: false })}>
      <Textarea
        label={m.photo_caption()}
        name="caption"
        maxlength={500}
        value={form?.caption ?? photo.caption ?? ""}
        error={form?.problem === "too_long"}
        endText={form?.problem === "too_long" ? m.photo_caption_too_long() : undefined}
      />
      <Button type="submit" variant="outlined">{m.photo_caption_save()}</Button>
    </form>
  {/if}

  {#if data.canDelete}
    <form method="post" action="?/delete" use:enhance={withToast(m.photo_deleted, { confirm: m.photo_delete_confirm })}>
      <Button type="submit" variant="outlined" color="critical">{m.photo_delete()}</Button>
    </form>
  {/if}

  <Comments
    parentId={photo.id}
    comments={data.comments}
    total={photo.commentCount}
    now={data.now}
    back="/photos/{photo.id}"
  />
</main>
