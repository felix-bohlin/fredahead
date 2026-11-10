<script lang="ts">
  import { Card, CardHeader } from "opui-css/svelte"
  import { mediaUrl } from "#lib/domain/images.ts"
  import { m } from "#lib/paraglide/messages.js"

  let {
    album,
    showOwner = true,
  }: {
    album: {
      id: number
      title: string
      kind: "personal" | "shared"
      ownerName: string | null
      photoCount: number
      coverKey: string | null
    }
    showOwner?: boolean
  } = $props()
</script>

<Card as="article" variant="outlined" orientation="vertical" density="dense" class="fh-album-card">
  {#if album.coverKey}
    <img src={mediaUrl("photo", album.coverKey)} alt="" loading="lazy" />
  {:else}
    <div class="fh-album-empty" aria-hidden="true">📷</div>
  {/if}
  <CardHeader as="hgroup">
    <h3><a class="ui-card-link" href="/albums/{album.id}">{album.title}</a></h3>
    <p class="fh-muted">
      {m.album_photo_count({ count: album.photoCount })}
      {#if album.kind === "shared"}
        · {m.album_shared_badge()}
      {:else if showOwner && album.ownerName}
        · {m.album_by({ name: album.ownerName })}
      {/if}
    </p>
  </CardHeader>
</Card>
