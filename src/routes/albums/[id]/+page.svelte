<script lang="ts">
  import EmptyState from "#lib/opui-next/components/EmptyState/EmptyState.svelte"
  import { Accordion, AccordionContent, AccordionSummary, Button, TextField } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { withToast } from "#lib/client/toast.ts"
  import PhotoUploader from "#lib/components/PhotoUploader.svelte"
  import { mediaUrl } from "#lib/domain/images.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { data, form } = $props()

  const album = $derived(data.album)
  const lastId = $derived(data.photos.at(-1)?.id)

</script>

<svelte:head>
  <title>{album.title} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main fh-main-wide ui-layout-column">
  <hgroup>
    <p><a href="/albums">{m.albums_title()}</a></p>
    <h1>{album.title}</h1>
    <p class="fh-muted">
      {m.album_photo_count({ count: album.photoCount })}
      {#if album.kind === "shared"}
        · {m.album_shared_badge()}
      {:else if album.ownerName}
        · <a href="/u/{album.ownerUsername}">{m.album_by({ name: album.ownerName })}</a>
      {/if}
    </p>
  </hgroup>

  {#if data.canAdd}
    <section aria-label={m.album_add_photos()}>
      <PhotoUploader
        fields={{ albumId: String(album.id) }}
        description={data.photos.length ? undefined : m.album_empty_hint()}
      />
    </section>
  {/if}

  {#if data.photos.length}
    <ul class="fh-photo-grid" aria-label={album.title}>
      {#each data.photos as photo, i (photo.id)}
        <li>
          <a class="ui-skeleton" href="/photos/{photo.id}">
            <img
              src={mediaUrl("photo", photo.key)}
              alt={photo.caption ?? m.post_photo_alt({ n: i + 1, count: data.photos.length })}
              width={photo.width}
              height={photo.height}
              loading="lazy"
            />
          </a>
        </li>
      {/each}
    </ul>
  {:else if !data.canAdd}
    <EmptyState label={m.album_empty()}>
      {#snippet icon()}📷{/snippet}
    </EmptyState>
  {/if}

  {#if data.more && lastId}
    <Button href="?before={lastId}" variant="outlined">{m.album_more()}</Button>
  {/if}

  {#if data.canEdit || data.canDelete}
    <Accordion variant="outlined" open={!!form?.problem}>
      <AccordionSummary>{m.album_settings()}</AccordionSummary>
      <AccordionContent>
      <div class="ui-layout-column">
        {#if data.canEdit}
          <form method="post" action="?/rename" class="ui-form fh-composer" use:enhance={withToast(m.album_renamed, { reset: false })}>
            <TextField
              label={m.album_name()}
              name="title"
              maxlength={60}
              required
              value={form?.title ?? album.title}
              error={form?.problem === "title"}
              endText={form?.problem === "title" ? m.album_problem_title() : undefined}
            />
            <Button type="submit" variant="outlined">{m.album_rename()}</Button>
          </form>
        {/if}
        {#if data.canDelete}
          <form method="post" action="?/delete" use:enhance={withToast(m.album_deleted, { confirm: m.album_delete_confirm })}>
            <Button type="submit" variant="outlined" color="critical">{m.album_delete()}</Button>
          </form>
        {/if}
      </div>
      </AccordionContent>
    </Accordion>
  {/if}
</main>
