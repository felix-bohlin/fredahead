<script lang="ts">
  import EmptyState from "#lib/opui-next/components/EmptyState/EmptyState.svelte"
  import {
    Button,
    Callout,
    CalloutContent,
    Card,
    CardContent,
    CardHeader,
    Progress,
    Textarea,
    TextField,
  } from "opui-css/svelte"
  import { onMount, tick } from "svelte"
  import { enhance } from "$app/forms"
  import { mentionAutocomplete } from "#lib/client/mention-autocomplete.ts"
  import { withToast } from "#lib/client/toast.ts"
  import RichText from "#lib/components/RichText.svelte"
  import AlbumCard from "#lib/components/AlbumCard.svelte"
  import BestFriendButtons from "#lib/components/BestFriendButtons.svelte"
  import FriendButtons from "#lib/components/FriendButtons.svelte"
  import RelativeTime from "#lib/components/RelativeTime.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import PostCard from "#lib/components/PostCard.svelte"
  import ProfileEditor from "#lib/components/ProfileEditor.svelte"
  import { possessive } from "#lib/domain/names.ts"
  import { themeScope } from "#lib/domain/profile-theme.ts"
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
  const level = $derived(data.points)
  // The member's own look (color, light/dark, heading font, vibe) for this page.
  const scope = $derived(themeScope(data.theme))

  // Your own profile is edited right here: the card turns into the form.
  // ?edit (the menu's link, or no JavaScript) opens it too.
  let opened = $state(false)
  const failed = $derived(form && "profileProblem" in form ? { problem: form.profileProblem ?? "name", displayName: form.displayName, presentation: form.presentation } : null)
  const editing = $derived(data.isMe && (opened || data.editing || !!failed))

  async function startEditing(event: MouseEvent) {
    event.preventDefault()
    opened = true
    await tick()
    document.querySelector<HTMLInputElement>(".fh-profile-editor input[name=displayName]")?.focus()
  }

  async function stopEditing() {
    opened = false
    await tick()
    document.querySelector<HTMLElement>(".fh-edit-profile")?.focus()
  }

  // A visit counts once the page is actually shown (not when a link
  // preloads it). Without JavaScript nobody is logged, which is fine.
  onMount(() => {
    if (data.isMe) return
    void fetch("?/visit", {
      method: "POST",
      body: new FormData(),
      headers: { "x-sveltekit-action": "true" },
    })
  })
</script>

<svelte:head>
  <title>{m.profile_title({ owner: possessive(p.displayName, getLocale()) })} · {m.site_name()}</title>
</svelte:head>

<main class={["fh-main", "ui-layout-column", "fh-profile", scope && "fh-profile-theme", scope?.class]} style={scope?.style} data-theme-scope={scope ? "" : undefined}>
  <Card as="section" variant="outlined" class="fh-profile-card">
    {#if editing}
    <CardContent>
      <ProfileEditor profile={p} {failed} onclose={stopEditing} />
    </CardContent>
    {:else}
    <CardHeader as="div">
      <div class="ui-layout-media fh-profile-head">
        <UserAvatar name={p.displayName} size="large" avatarKey={p.avatarKey} crown={p.isBirthdayPerson || data.birthdayToday} />
        <hgroup>
          <h1>{p.displayName}</h1>
          <p class="fh-muted">@{p.username}</p>
          {#if data.birthdayToday}<p class="fh-birthday-today">🎂 {m.profile_birthday_today()}</p>{/if}
          {#if p.statusText}
            <p class="fh-status">”{p.statusText}” {#if p.statusAt}<span class="fh-muted">· <RelativeTime time={p.statusAt} now={data.now} /></span>{/if}</p>
          {/if}
        </hgroup>
      </div>
    </CardHeader>
    <CardContent>
      {#if placeholder}
        <Callout severity="info"><CalloutContent><p>{m.profile_placeholder({ name: p.displayName })}</p></CalloutContent></Callout>
      {/if}
      {#if p.presentation}<RichText text={p.presentation} />{/if}
      {#if !placeholder}
        <div class="fh-level">
          <p>
            <a href="/leaderboard"><strong>{m.level_line({ number: level.number, title: level.level[getLocale()] })}</strong></a>
            <span class="fh-muted">· {m.points_count({ count: level.points })}</span>
          </p>
          {#if level.next}
            <Progress
              value={Math.round(level.progress * 100)}
              max={100}
              aria-label={m.level_progress_label({ title: level.next[getLocale()] })}
            />
            <p class="fh-muted">{m.level_to_next({ count: level.next.min - level.points, title: level.next[getLocale()] })}</p>
          {/if}
        </div>
      {/if}
      <p class="fh-muted fh-facts">
        {#if !placeholder}<span>{m.profile_member_since({ date: since })}</span>{/if}
        {#if birthday}<span>{m.profile_birthday({ date: birthday })}</span>{/if}
        {#if p.bestFriendUsername}
          <span>{m.profile_best_friend()} <a class="fh-name" href="/u/{p.bestFriendUsername}">{p.bestFriendName}</a> 💖</span>
        {/if}
        {#if p.invitedByUsername}
          <span>{m.profile_invited_by()} <a class="fh-name" href="/u/{p.invitedByUsername}">{p.invitedByName}</a></span>
        {/if}
      </p>
      {#if data.isMe}
        <div class="ui-layout-column fh-profile-own">
          <form method="post" action="?/status" class="ui-form fh-composer fh-status-form" use:enhance={withToast(m.status_saved, { reset: false })}>
            <TextField
              label={m.status_label()}
              name="status"
              maxlength={80}
              placeholder={m.status_placeholder()}
              value={form && "status" in form ? form.status : (p.statusText ?? "")}
              error={form?.problem === "status"}
              endText={form?.problem === "status" ? m.status_too_long() : undefined}
            />
            <Button type="submit" variant="outlined">{m.status_save()}</Button>
          </form>
          <div class="fh-profile-tools">
            <Button href="?edit=1" class="fh-edit-profile" size="small" variant="tonal" aria-expanded={editing} onclick={startEditing}><span aria-hidden="true">✏️</span> <span class="ui-text">{m.nav_edit_profile()}</span></Button>
            <Button href="/settings/theme" size="small" variant="tonal"><span aria-hidden="true">🎨</span> <span class="ui-text">{m.nav_theme()}</span></Button>
            <Button href="/u/{p.username}/book" size="small" variant="tonal"><span aria-hidden="true">📖</span> <span class="ui-text">{m.book_link()}</span></Button>
          </div>
        </div>
      {:else if !placeholder && p.status === "active"}
        <div class="ui-layout-column ui-small">
          <div class="ui-layout-row ui-small">
            <FriendButtons relation={data.relation} name={p.displayName} />
            <Button href="/messages/{p.username}" size="small" variant="outlined">💬 {m.profile_message()}</Button>
          </div>
          {#if data.bf}<BestFriendButtons name={p.displayName} bf={data.bf} />{/if}
        </div>
      {/if}
    </CardContent>
    {/if}
  </Card>

  <section class="ui-layout-column fh-panel fh-panel-friends" aria-labelledby="friends-title">
    <h2 id="friends-title">{m.friends_title()} <span class="fh-muted fh-heading-note">· {m.friends_count({ count: data.friendCount })}</span></h2>
    {#if data.friends.length}
      <ul class="fh-friend-row">
        {#each data.friends as friend (friend.id)}
          <li>
            <UserAvatar name={friend.displayName} avatarKey={friend.avatarKey} crown={friend.isBirthdayPerson} href="/u/{friend.username}" />
          </li>
        {/each}
      </ul>
      {#if data.friendCount > data.friends.length}
        <a href="/u/{p.username}/friends">{m.friends_all()} →</a>
      {/if}
    {:else}
      <p class="fh-muted">{m.friends_none()}</p>
    {/if}
  </section>

  <section class="ui-layout-column fh-panel fh-panel-visitors" aria-labelledby="visitors-title">
    <h2 id="visitors-title">{m.visitors_title()}</h2>
    {#if data.visitors.length}
      <ol class="fh-visitors">
        {#each data.visitors as visitor (visitor.username)}
          <li>
            <UserAvatar name={visitor.displayName} size="small" avatarKey={visitor.avatarKey} />
            <a class="fh-name" href="/u/{visitor.username}">{visitor.displayName}</a>
            <span class="fh-muted"><RelativeTime time={visitor.visitedAt} now={data.now} /></span>
          </li>
        {/each}
      </ol>
    {:else}
      <p class="fh-muted">{m.visitors_none()}</p>
    {/if}
  </section>

  {#if data.albums.length || data.isMe}
    <section class="ui-layout-column fh-panel fh-panel-albums" aria-labelledby="albums-title">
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

  <section class="ui-layout-column fh-wall" aria-labelledby="wall-title">
    <h2 id="wall-title">{m.wall_title()}</h2>

    {#if data.canWrite}
      <form method="post" action="?/wallPost" class="ui-form fh-composer fh-composer-card" use:enhance={withToast(m.wall_posted)}>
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
          {@attach mentionAutocomplete()}
        />
        <Button type="submit" variant="filled" color="primary">{m.wall_post()}</Button>
      </form>
    {/if}

    {#each data.wall.posts as post (post.id)}
      <PostCard {post} now={data.now} deleteAction="?/deletePost" />
    {:else}
      <EmptyState label={m.wall_empty()} description={data.canWrite ? m.wall_empty_hint() : undefined} dense>
        {#snippet icon()}✍️{/snippet}
      </EmptyState>
    {/each}

    {#if data.wall.more && lastId}
      <Button href="?before={lastId}#wall-title" variant="outlined">{m.wall_more()}</Button>
    {/if}
  </section>
</main>
