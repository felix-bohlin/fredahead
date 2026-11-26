<script lang="ts">
  import { untrack } from "svelte"
  import { Button, Field } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { withToast } from "#lib/client/toast.ts"
  import Comments from "#lib/components/Comments.svelte"
  import ReactionBar from "#lib/components/ReactionBar.svelte"
  import RelativeTime from "#lib/components/RelativeTime.svelte"
  import RichText from "#lib/components/RichText.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { mediaUrl } from "#lib/domain/images.ts"
  import { formatDate } from "#lib/format.ts"
  import { describedBy } from "#lib/field.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data, form } = $props()

  const photo = $derived(data.photo)
  // What the photo is, for the heading and the title: its caption, or who
  // added it and when (so photos without one don't all share a title).
  const what = $derived(
    photo.caption
      ? photo.caption.length > 60
        ? `${photo.caption.slice(0, 57).trimEnd()}…`
        : photo.caption
      : `${m.photo_alt({ name: photo.uploaderName })}, ${formatDate(photo.createdAt, getLocale())}`,
  )

  // Bound so the server renders it and text typed before hydration stays;
  // defaultValue is where a form reset goes back to.
  let captionText = $state(untrack(() => form?.caption ?? photo.caption ?? ""))
</script>

<svelte:head>
  <title>{what} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main fh-main-wide ui-layout-column">
  <h1 class="ui-sr-only">{what}</h1>
  {#if photo.postId}
    <a href="/s/{photo.postId}">← {m.photo_back_to_post()}</a>
  {/if}

  <figure class="fh-photo">
    <!-- The image's alt is the link's name; "open in full size" is added, not swapped in. -->
    <!-- A shimmer behind the photo until it's in (OPUI-next Skeleton). -->
    <a class="ui-skeleton" href={mediaUrl("photo", photo.key, "f")}>
      <img
        src={mediaUrl("photo", photo.key, "f")}
        alt={photo.caption ?? m.photo_alt({ name: photo.uploaderName })}
        width={photo.width}
        height={photo.height}
      />
      <span class="ui-sr-only"> ({m.photo_open_full()})</span>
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
      <Field for="photo-caption" label={m.photo_caption()} endText={form?.problem === "too_long" ? m.photo_caption_too_long() : undefined}>
        <textarea
          id="photo-caption"
          name="caption"
          maxlength={500}
          bind:value={captionText}
          defaultValue={form?.caption ?? photo.caption ?? ""}
          aria-invalid={form?.problem === "too_long" ? "true" : undefined}
          aria-describedby={describedBy("photo-caption", { "end-text": form?.problem === "too_long" })}
        ></textarea>
      </Field>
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
