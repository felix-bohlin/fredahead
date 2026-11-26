<script lang="ts">
  import EmptyState from "#lib/opui-next/components/EmptyState/EmptyState.svelte"
  import {
    Button,
    Callout,
    CalloutContent,
    Card,
    CardContent,
    CardHeader,
    Drawer,
    DrawerContent,
    DrawerHeader,
    DrawerTitle,
    CharacterCount,
    Field,
    Progress,
    ToggleButton,
    ToggleGroup,
  } from "opui-css/svelte"
  import { onMount, tick, untrack } from "svelte"
  import { enhance } from "$app/forms"
  import { swallowClickThrough } from "#lib/client/click-through.ts"
  import { mentionAutocomplete } from "#lib/client/mention-autocomplete.ts"
  import { confirmToast, withToast } from "#lib/client/toast.ts"
  import MoodBadge, { MOOD_NAMES } from "#lib/components/MoodBadge.svelte"
  import RichText from "#lib/components/RichText.svelte"
  import RelativeTime from "#lib/components/RelativeTime.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import PostCard from "#lib/components/PostCard.svelte"
  import ProfileActions from "#lib/components/ProfileActions.svelte"
  import ProfileEditor from "#lib/components/ProfileEditor.svelte"
  import { MOOD_IDS, MOODS, parseMood } from "#lib/domain/moods.ts"
  import { possessive } from "#lib/domain/names.ts"
  import { themeScope } from "#lib/domain/profile-theme.ts"
  import { describedBy } from "#lib/field.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data, form } = $props()

  const p = $derived(data.profile)
  const wallLabel = $derived(
    data.isMe ? m.wall_write_own() : m.wall_write_label({ owner: possessive(p.displayName, getLocale()) }),
  )
  const mood = $derived(parseMood(p.statusMood))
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

  // An empty wall of your own: send it to your pals (the share sheet on a
  // phone, the clipboard elsewhere).
  async function shareWall() {
    const url = `${location.origin}/u/${p.username}`
    try {
      if (navigator.share) await navigator.share({ title: m.site_name(), url })
      else {
        await navigator.clipboard.writeText(url)
        confirmToast(m.copied())
      }
    } catch {
      // Cancelled, or no clipboard: nothing to say.
    }
  }

  // Your mood and status, set in a sheet from the status line itself.
  let moodChoice = $state(untrack(() => (form && "mood" in form ? (form.mood ?? "") : (parseMood(data.profile.statusMood) ?? ""))))
  const closeStatus = () => (document.getElementById("fh-status-sheet") as HTMLDialogElement | null)?.close()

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
  // Bound so the server renders it and text typed before hydration stays;
  // defaultValue is where a form reset goes back to.
  let wallText = $state(untrack(() => form?.body ?? ""))
</script>

<svelte:head>
  <title>{m.profile_title({ owner: possessive(p.displayName, getLocale()) })} · {m.site_name()}</title>
</svelte:head>

<main
  class={["fh-main", "ui-layout-column", "fh-profile", scope && "fh-profile-theme", scope?.class]}
  style={scope?.style}
  data-theme-scope={scope ? "" : undefined}
  data-editing={editing ? "" : undefined}
>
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
          {#if data.isMe}
            <!-- Tap your status to change it (a sheet; invoker commands, so no script needed). -->
            <button type="button" class="fh-status fh-status-edit" command="show-modal" commandfor="fh-status-sheet">
              {#if p.statusText || mood}
                {#if mood}<MoodBadge {mood} label />{/if}
                {#if p.statusText}”{p.statusText}”{/if}
              {:else}
                <span class="fh-muted">{m.status_placeholder()}</span>
              {/if}
              <span aria-hidden="true">✏️</span><span class="ui-sr-only">{m.status_edit()}</span>
            </button>
          {:else if p.statusText || mood}
            <p class="fh-status">
              {#if mood}<MoodBadge {mood} label />{/if}
              {#if p.statusText}”{p.statusText}”{/if}
              {#if p.statusAt}<span class="fh-muted">· <RelativeTime time={p.statusAt} now={data.now} /></span>{/if}
            </p>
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
          {#if level.next && data.isMe}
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
        <div class="ui-layout-column fh-profile-actions">
          <div class="fh-profile-tools fh-profile-tiles">
            <Button href="?edit=1" class="fh-edit-profile" size="small" variant="tonal" aria-expanded={editing} onclick={startEditing}><span aria-hidden="true">✏️</span> <span class="ui-text">{m.nav_edit_profile()}</span></Button>
            <Button href="/settings/theme" size="small" variant="tonal"><span aria-hidden="true">🎨</span> <span class="ui-text">{m.nav_theme()}</span></Button>
            <Button href="/u/{p.username}/book" size="small" variant="tonal"><span aria-hidden="true">📖</span> <span class="ui-text">{m.book_link()}</span></Button>
          </div>
        </div>
      {:else if !placeholder && p.status === "active"}
        <ProfileActions username={p.username} name={p.displayName} relation={data.relation} bf={data.bf} />
      {/if}
    </CardContent>
    {/if}
  </Card>

  <!-- Phones: side by side; wide screens: the side column (the wrapper is display: contents). -->
  <div class="fh-profile-panels">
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
      {#if data.isMe}<a href="/members">{m.friends_find()} →</a>{/if}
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

  </div>

  <section class="ui-layout-column fh-wall" aria-labelledby="wall-title">
    <h2 id="wall-title">{m.wall_title()}</h2>

    {#if data.canWrite}
      <!-- One line until you write in it (like the timeline composer). -->
      <form id="fh-wall-write" method="post" action="?/wallPost" class="ui-form fh-composer fh-composer-card fh-fold" use:enhance={withToast(m.wall_posted)}>
        <Field for="wall-body" label={wallLabel} hideLabel>
          <textarea
            id="wall-body"
            placeholder={wallLabel}
            rows={1}
            name="body"
            maxlength={2000}
            required
            bind:value={wallText}
            defaultValue={form?.body ?? ""}
            aria-invalid={form?.problem ? "true" : undefined}
            aria-describedby={describedBy("wall-body", { "end-text": form?.problem })}
            {@attach mentionAutocomplete()}
          ></textarea>
          {#snippet endText()}
            {form?.problem ? problems[form.problem]?.() : ""}<CharacterCount label={m.characters_left({ count: "{count}" })} />
          {/snippet}
        </Field>
        <Button type="submit" variant="filled" color="primary" class="fh-fold-hide">{m.wall_post()}</Button>
      </form>
    {/if}

    {#each data.wall.posts as post (post.id)}
      <PostCard {post} now={data.now} deleteAction="?/deletePost" />
    {:else}
      <EmptyState label={m.wall_empty()} description={data.isMe ? m.wall_empty_own_hint() : data.canWrite ? m.wall_empty_hint() : undefined} dense>
        {#snippet icon()}✍️{/snippet}
        {#snippet actions()}
          {#if data.isMe}
            <!-- Sharing needs a script (the system share sheet, or the clipboard). -->
            <Button type="button" size="small" variant="outlined" class="fh-js-only" onclick={shareWall}>{m.wall_share()}</Button>
          {/if}
        {/snippet}
      </EmptyState>
    {/each}

    {#if data.wall.more && lastId}
      <Button href="?before={lastId}#wall-title" variant="outlined">{m.wall_more()}</Button>
    {/if}
  </section>
</main>

{#if data.isMe}
  <!-- Your mood and status: twelve moods to tap, and a line of text. -->
  <Drawer id="fh-status-sheet" side="block-end" class="fh-status-sheet" oncancel={swallowClickThrough}>
    <DrawerHeader closeButton closeLabel={m.close()}>
      <DrawerTitle>{m.status_edit()}</DrawerTitle>
    </DrawerHeader>
    <DrawerContent>
      <form
        method="post"
        action="?/status"
        class="ui-form fh-composer fh-status-form"
        use:enhance={withToast(m.status_saved, {
          reset: false,
          onsuccess: closeStatus,
          focus: () => document.querySelector<HTMLElement>(".fh-status-edit"),
        })}
      >
        <fieldset class="fh-mood-fieldset">
          <legend>{m.mood_label()}</legend>
          <ToggleGroup name="mood" size="small" bind:value={moodChoice} class="fh-mood-picker">
            <ToggleButton value="">{m.mood_none()}</ToggleButton>
            {#each MOOD_IDS as id (id)}
              <ToggleButton value={id}><span aria-hidden="true">{MOODS[id]}</span> {MOOD_NAMES[id]()}</ToggleButton>
            {/each}
          </ToggleGroup>
        </fieldset>
        <Field for="status-text" label={m.status_label()} endText={form?.problem === "status" ? m.status_too_long() : undefined}>
          <input
            id="status-text"
            name="status"
            maxlength={80}
            placeholder={m.status_placeholder()}
            defaultValue={form && "status" in form ? form.status : (p.statusText ?? "")}
            aria-invalid={form?.problem === "status" ? "true" : undefined}
            aria-describedby={describedBy("status-text", { "end-text": form?.problem === "status" })}
          />
        </Field>
        <Button type="submit" variant="filled" color="primary">{m.status_save()}</Button>
      </form>
    </DrawerContent>
  </Drawer>
{/if}
