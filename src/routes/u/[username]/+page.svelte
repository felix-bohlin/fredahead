<script lang="ts">
  import EmptyState from "#lib/opui-next/components/EmptyState/EmptyState.svelte"
  import {
    Button,
    Callout,
    CalloutContent,
    Card,
    CardContent,
    CardHeader,
    Textarea,
  } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { withToast } from "#lib/client/toast.ts"
  import RichText from "#lib/components/RichText.svelte"
  import AlbumCard from "#lib/components/AlbumCard.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import PostCard from "#lib/components/PostCard.svelte"
  import { possessive } from "#lib/domain/names.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data, form } = $props()

  const p = $derived(data.profile)
  const placeholder = $derived(p.status === "placeholder")
  const since = $derived(
    new Intl.DateTimeFormat(getLocale() === "sv" ? "sv-SE" : "en-GB", { month: "long", year: "numeric" }).format(p.createdAt),
  )
  const birthday = $derived(
    p.birthdayDay && p.birthdayMonth
      ? new Intl.DateTimeFormat(getLocale() === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(
          Date.UTC(2000, p.birthdayMonth - 1, p.birthdayDay),
        )
      : null,
  )
  const problems: Record<string, () => string> = {
    empty: m.wall_problem_empty,
    too_long: m.wall_problem_too_long,
    not_allowed: m.wall_problem_not_allowed,
    gone: m.wall_problem_not_allowed,
  }
  const lastId = $derived(data.wall.posts.at(-1)?.id)
</script>

<svelte:head>
  <title>{m.profile_title({ owner: possessive(p.displayName, getLocale()) })} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <Card as="section" variant="outlined">
    <CardHeader as="div">
      <div class="ui-layout-row">
        <UserAvatar name={p.displayName} size="large" avatarKey={p.avatarKey} crown={p.isBirthdayPerson} />
        <hgroup>
          <h1>{p.displayName}</h1>
          <p class="fh-muted">@{p.username}</p>
        </hgroup>
      </div>
    </CardHeader>
    <CardContent>
      {#if placeholder}
        <Callout severity="info"><CalloutContent><p>{m.profile_placeholder({ name: p.displayName })}</p></CalloutContent></Callout>
      {/if}
      {#if p.presentation}<RichText text={p.presentation} />{/if}
      <p class="fh-muted fh-facts">
        {#if !placeholder}<span>{m.profile_member_since({ date: since })}</span>{/if}
        {#if birthday}<span>{m.profile_birthday({ date: birthday })}</span>{/if}
        {#if p.invitedByUsername}
          <span>{m.profile_invited_by()} <a href="/u/{p.invitedByUsername}">{p.invitedByName}</a></span>
        {/if}
      </p>
      {#if data.isMe}
        <Button href="/settings/profile" size="small" variant="outlined">{m.nav_edit_profile()}</Button>
      {/if}
    </CardContent>
  </Card>

  {#if data.albums.length || data.isMe}
    <section class="ui-layout-column" aria-labelledby="albums-title">
      <h2 id="albums-title">{m.profile_albums()}</h2>
      {#if data.albums.length}
        <div class="fh-album-grid">
          {#each data.albums as album (album.id)}
            <AlbumCard {album} showOwner={false} />
          {/each}
        </div>
      {:else}
        <p class="fh-muted">{m.profile_no_albums()} <a href="/albums#new-album-title">{m.album_new()} →</a></p>
      {/if}
    </section>
  {/if}

  <section class="ui-layout-column" aria-labelledby="wall-title">
    <h2 id="wall-title">{m.wall_title()}</h2>

    {#if data.canWrite}
      <form method="post" action="?/wallPost" class="ui-form fh-composer" use:enhance={withToast(m.wall_posted)}>
        <Textarea
          label={data.isMe ? m.wall_write_own() : m.wall_write_label({ owner: possessive(p.displayName, getLocale()) })}
          name="body"
          maxlength={2000}
          characterCount
          characterCountLabel={m.characters_left({ count: "{count}" })}
          required
          value={form?.body ?? ""}
          error={!!form?.problem}
          endText={form?.problem ? problems[form.problem]?.() : undefined}
        />
        <Button type="submit" variant="filled" color="primary">{m.wall_post()}</Button>
      </form>
    {/if}

    {#each data.wall.posts as post (post.id)}
      <PostCard {post} now={data.now} deleteAction="?/deletePost" />
    {:else}
      <EmptyState title={m.wall_empty()} description={data.canWrite ? m.wall_empty_hint() : undefined} dense>
        {#snippet icon()}✍️{/snippet}
      </EmptyState>
    {/each}

    {#if data.wall.more && lastId}
      <Button href="?before={lastId}#wall-title" variant="outlined">{m.wall_more()}</Button>
    {/if}
  </section>
</main>
