<!-- A post's photos: one big, or a grid of square crops. Each links to its photo page. -->
<script lang="ts">
  import { fitWithin, IMAGE_SPECS, mediaUrl } from "#lib/domain/images.ts"
  import { m } from "#lib/paraglide/messages.js"

  let {
    photos,
  }: {
    photos: { id: number; key: string; width: number; height: number }[]
  } = $props()

  const single = $derived(photos.length === 1)
  const thumbWidth = (photo: { width: number; height: number }) =>
    fitWithin(photo, IMAGE_SPECS.photo.thumb).width
</script>

<div class="fh-post-photos" data-count={Math.min(photos.length, 4)}>
  {#each photos as photo, i (photo.id)}
    <a class="ui-skeleton" href="/photos/{photo.id}">
      <img
        src={mediaUrl("photo", photo.key)}
        srcset="{mediaUrl('photo', photo.key)} {thumbWidth(photo)}w, {mediaUrl('photo', photo.key, 'f')} {photo.width}w"
        sizes={single ? "(min-width: 50rem) 46rem, 100vw" : "(min-width: 50rem) 23rem, 50vw"}
        width={photo.width}
        height={photo.height}
        alt={m.post_photo_alt({ n: i + 1, count: photos.length })}
        loading="lazy"
      />
    </a>
  {/each}
</div>
