<script lang="ts">
  import EmptyState from "#lib/opui-next/components/EmptyState/EmptyState.svelte"
  import { Button, Card, CardContent, Checkbox, TextField } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { keepFocus } from "#lib/client/toast.ts"
  import AlbumCard from "#lib/components/AlbumCard.svelte"
  import { m } from "#lib/paraglide/messages.js"

  let { data, form } = $props()
</script>

<svelte:head>
  <title>{m.albums_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <h1>{m.albums_title()}</h1>

  {#if data.shared.length}
    <section class="ui-layout-column" aria-labelledby="shared-title">
      <hgroup>
        <h2 id="shared-title">{m.albums_shared()}</h2>
        <p class="fh-muted">{m.albums_shared_lead()}</p>
      </hgroup>
      <div class="fh-album-grid">
        {#each data.shared as album (album.id)}
          <AlbumCard {album} />
        {/each}
      </div>
    </section>
  {/if}

  <section class="ui-layout-column" aria-labelledby="personal-title">
    <h2 id="personal-title">{m.albums_personal()}</h2>
    {#if data.personal.length}
      <div class="fh-album-grid">
        {#each data.personal as album (album.id)}
          <AlbumCard {album} />
        {/each}
      </div>
    {:else}
      <EmptyState label={m.albums_none()} description={m.albums_none_hint()} dense>
        {#snippet icon()}🖼️{/snippet}
      </EmptyState>
    {/if}
  </section>

  <Card as="section" variant="outlined" aria-labelledby="new-album-title">
    <CardContent>
      <h2 id="new-album-title">{m.album_new()}</h2>
      <form method="post" action="?/create" class="ui-form fh-composer" use:enhance={keepFocus()}>
        <TextField
          label={m.album_name()}
          name="title"
          maxlength={60}
          required
          value={form?.title ?? ""}
          error={form?.problem === "title"}
          endText={form?.problem === "title" ? m.album_problem_title() : undefined}
        />
        {#if data.canCreateShared}
          <Checkbox label={m.album_shared_check()} name="shared" />
        {/if}
        <Button type="submit" variant="filled" color="primary">{m.album_create()}</Button>
      </form>
    </CardContent>
  </Card>
</main>
