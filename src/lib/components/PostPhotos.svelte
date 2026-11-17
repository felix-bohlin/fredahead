<!-- A post's photos: one big, or a grid of square crops. Each links to its
     photo page, the share link; with JavaScript a tap opens them full screen
     instead, where you swipe between them and down to close. -->
<script lang="ts">
  import { fitWithin, IMAGE_SPECS, mediaUrl } from "#lib/domain/images.ts"
  import Lightbox from "#lib/opui-next/components/Lightbox/Lightbox.svelte"
  import { m } from "#lib/paraglide/messages.js"

  let {
    photos,
  }: {
    photos: { id: number; key: string; width: number; height: number }[]
  } = $props()

  const single = $derived(photos.length === 1)
  const viewerId = $props.id()
  /** The photo open full screen, if any. */
  let viewing = $state<number | null>(null)
  /** Each opening gets a fresh viewer, even while the last one closes. */
  let session = $state(0)

  const alt = (i: number) => m.post_photo_alt({ n: i + 1, count: photos.length })
  // A plain click opens the viewer; a new tab or window still gets the page.
  const view = (event: MouseEvent, i: number) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    session += 1
    viewing = i
  }
  const thumbWidth = (photo: { width: number; height: number }) =>
    fitWithin(photo, IMAGE_SPECS.photo.thumb).width
</script>

<div class="fh-post-photos" data-count={Math.min(photos.length, 4)}>
  {#each photos as photo, i (photo.id)}
    <a class="ui-skeleton" href="/photos/{photo.id}" onclick={(event) => view(event, i)}>
      <img
        src={mediaUrl("photo", photo.key)}
        srcset="{mediaUrl('photo', photo.key)} {thumbWidth(photo)}w, {mediaUrl('photo', photo.key, 'f')} {photo.width}w"
        sizes={single ? "(min-width: 50rem) 46rem, 100vw" : "(min-width: 50rem) 23rem, 50vw"}
        width={photo.width}
        height={photo.height}
        alt={alt(i)}
        loading="lazy"
      />
    </a>
  {/each}
</div>

{#if viewing !== null}
  {#key session}
  {@const opened = session}
  <Lightbox
    id="fh-photos-{viewerId}-{opened}"
    label={m.post_photos_viewer()}
    closeLabel={m.close()}
    start={viewing}
    onclose={() => {
      if (opened === session) viewing = null
    }}
    photos={photos.map((photo, i) => ({
      src: mediaUrl("photo", photo.key, "f"),
      srcset: `${mediaUrl("photo", photo.key)} ${thumbWidth(photo)}w, ${mediaUrl("photo", photo.key, "f")} ${photo.width}w`,
      width: photo.width,
      height: photo.height,
      alt: alt(i),
    }))}
  />
  {/key}
{/if}
