<!--
  The chat view, Messenger-style: the inbox on the side and the open
  conversation next to it, so going from one chat to another is one click and
  never a trip back. New chats start in a dialog, a chat's details open in a
  drawer. On a phone it's one at a time: the inbox, or the chat with a way
  back. Everything here refreshes every few seconds while the tab is visible.
-->
<script lang="ts">
  import { Button, List, ListItem, TextField } from "opui-css/svelte"
  import { onMount } from "svelte"
  import { invalidate } from "$app/navigation"
  import { page } from "$app/state"
  import { hrefOf, keyOf, NEW_CHAT_ID, nameOf, newChat, rowLine } from "#lib/client/chat.svelte.ts"
  import Icon from "#lib/components/Icon.svelte"
  import NewChatDialog from "#lib/components/NewChatDialog.svelte"
  import RelativeTime from "#lib/components/RelativeTime.svelte"
  import GroupFaces from "#lib/components/GroupFaces.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { THREAD_POLL_MS } from "#lib/domain/messages.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { data, children } = $props()

  /** A conversation is open (not just the inbox). */
  const inThread = $derived(page.url.pathname !== "/messages")

  let filter = $state("")
  const matches = (name: string) =>
    !filter.trim() || name.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase())
  const shown = $derived(data.inbox.filter((item) => matches(nameOf(item))))

  // The on-screen keyboard. An iPhone doesn't shrink the page for it (dvb
  // stays the same) and scrolls the whole page instead, taking the chat's
  // head out of view: the chat follows the visual viewport's height
  // (--fh-vvh, see app.css). Android resizes the page itself when the
  // viewport meta asks, for the chat view only (elsewhere the tab bar would
  // ride up on the keyboard).
  onMount(() => {
    const viewport = window.visualViewport
    const root = document.documentElement
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
    const before = meta?.content ?? ""
    if (meta && !before.includes("interactive-widget")) meta.content = `${before}, interactive-widget=resizes-content`
    const follow = () => {
      if (!viewport) return
      root.style.setProperty("--fh-vvh", `${Math.round(viewport.height)}px`)
      // An iPhone's keyboard covers the home indicator, so the reply box
      // drops its room for it (app.css). Android shrinks the page instead.
      root.toggleAttribute("data-fh-keyboard", viewport.height < window.innerHeight - 100)
      // The page itself never needs to scroll here; undo the browser's nudge.
      if (window.scrollY && root.scrollHeight <= viewport.height + window.scrollY + 1) window.scrollTo(0, 0)
    }
    follow()
    viewport?.addEventListener("resize", follow)
    return () => {
      viewport?.removeEventListener("resize", follow)
      root.style.removeProperty("--fh-vvh")
      root.removeAttribute("data-fh-keyboard")
      if (meta) meta.content = before
    }
  })

  // One refresh for the whole view: the inbox and the open chat together.
  onMount(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void invalidate("chat:poll")
    }, THREAD_POLL_MS)
    return () => clearInterval(timer)
  })
</script>

{#snippet unreadMark(item: (typeof data.inbox)[number])}
  {#if item.unreadCount}
    <span class="fh-count"><span aria-hidden="true">{item.unreadCount > 9 ? "9+" : item.unreadCount}</span><span class="ui-sr-only">{m.nav_unread({ count: item.unreadCount })}</span></span>
  {:else if item.unread}
    <span class="fh-dot"><span class="ui-sr-only">{m.messages_unread()}</span></span>
  {/if}
{/snippet}

<div class="fh-chat-frame">
  <main class="fh-chat" data-thread={inThread ? "" : undefined}>
    <section class="fh-chat-side" aria-labelledby="fh-chat-heading">
      <div class="fh-chat-side-head">
        <!-- The page's h1 is the open chat's name; without one it's this. -->
        <svelte:element this={inThread ? "h2" : "h1"} id="fh-chat-heading" class="fh-chat-heading">{m.messages_title()}</svelte:element>
        <Button
          type="button"
          size="small"
          variant="tonal"
          command="show-modal"
          commandfor={NEW_CHAT_ID}
          onclick={() => newChat.prepare("person")}
        >
          <Icon name="add" /><span class="ui-text">{m.chat_new()}</span>
        </Button>
      </div>

      {#if data.inbox.length}
        <div class="fh-chat-search">
          <TextField
            label={m.chat_search()}
            hideLabel
            placeholder={m.chat_search()}
            type="search"
            size="small"
            bind:value={filter}
            autocomplete="off"
          />
        </div>
        <p class="ui-sr-only" role="status">{filter.trim() ? m.group_search_count({ count: shown.length }) : ""}</p>
        <List variant="transparent" class="fh-chat-list">
          {#each shown as item (keyOf(item))}
            <ListItem
              href={hrefOf(item)}
              aria-current={page.url.pathname === hrefOf(item) ? "page" : undefined}
              data-unread={item.unread ? "" : undefined}
              label={nameOf(item)}
              description={rowLine(item)}
              data-typing={item.typing ? "" : undefined}
            >
              {#snippet start()}
                {#if item.type === "group"}
                  <GroupFaces name={nameOf(item)} faces={item.faces} />
                {:else}
                  <UserAvatar name={nameOf(item)} size="small" avatarKey={item.other.avatarKey} />
                {/if}
              {/snippet}
              {#snippet end()}
                <span class="fh-muted fh-chat-when"><RelativeTime time={item.updatedAt} now={data.inboxNow} /></span>
                {@render unreadMark(item)}
              {/snippet}
            </ListItem>
          {/each}
        </List>
        {#if !shown.length}<p class="fh-muted fh-chat-note">{m.chat_no_hits()}</p>{/if}
      {:else}
        <p class="fh-muted fh-chat-note">{m.messages_empty()} {m.messages_empty_hint()}</p>
        {#if data.inviter}
          <div class="fh-chat-note">
            <Button href="/messages/{data.inviter.username}" size="small" variant="filled" color="primary">👋 {m.messages_hello({ name: data.inviter.displayName })}</Button>
          </div>
        {/if}
      {/if}
    </section>

    <div class="fh-chat-pane">
      <!-- A fresh chat per conversation: its draft, scroll and "read" state. -->
      {#key page.url.pathname}
        {@render children()}
      {/key}
    </div>
  </main>
</div>

<NewChatDialog people={data.people} />
