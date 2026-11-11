<!--
  The header's messages popover. Two views in one panel: the newest
  conversations, and one of them opened right here (the latest messages and
  a quick reply). Back returns to the list; "All messages" goes to /messages.
  It's a dialog-like popover, not a Menu, since a conversation isn't a list
  of actions, but it borrows the Menu's surface and anchoring (.ui-menu).
  Without JavaScript the rows are plain links to the thread pages.
-->
<script lang="ts">
  import { Button, List, ListItem, Message, Messages, Textarea } from "opui-css/svelte"
  import { tick } from "svelte"
  import { pulse } from "#lib/client/pulse.svelte.ts"
  import Icon from "#lib/components/Icon.svelte"
  import RelativeTime from "#lib/components/RelativeTime.svelte"
  import RichText from "#lib/components/RichText.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { MESSAGE_MAX, THREAD_POLL_MS } from "#lib/domain/messages.ts"
  import { shortTime } from "#lib/domain/time.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"
  import type { Conversation, Peek } from "#lib/server/services/inbox.ts"

  let { id }: { id: string } = $props()

  let panel = $state<HTMLElement>()
  let status = $state<"idle" | "loading" | "failed" | "ready">("idle")
  let now = $state(0)
  let items = $state<Conversation[]>([])

  /** The conversation open in the panel (null: the list). */
  let open = $state<{ key: string; query: string } | null>(null)
  let peekStatus = $state<"loading" | "failed" | "ready">("loading")
  let peek = $state<(Peek & { now: number }) | null>(null)
  let draft = $state("")
  let sending = $state(false)
  let sendProblem = $state<string | null>(null)

  const keyOf = (item: Conversation) => (item.type === "pm" ? `pm-${item.other.username}` : `group-${item.id}`)
  const hrefOf = (item: Conversation) => (item.type === "pm" ? `/messages/${item.other.username}` : `/groups/${item.id}`)
  const queryOf = (item: Conversation) => (item.type === "pm" ? `with=${item.other.username}` : `group=${item.id}`)
  const nameOf = (item: Conversation) => (item.type === "pm" ? item.other.displayName : item.name)
  const excerpt = (text: string) => (text.length > 60 ? `${text.slice(0, 57).trimEnd()}…` : text)
  function lastLine(item: Conversation) {
    if (item.type === "group" && item.lastBody === null) return m.group_no_messages()
    const who = item.lastFromMe
      ? `${m.messages_you()} `
      : item.type === "group" && item.lastSenderName
        ? `${item.lastSenderName}: `
        : ""
    return who + excerpt(item.lastBody ?? "")
  }

  async function loadList() {
    if (status !== "ready") status = "loading"
    try {
      const response = await fetch("/api/messages", { headers: { accept: "application/json" } })
      if (!response.ok) throw new Error(String(response.status))
      const data = (await response.json()) as { now: number; items: Conversation[] }
      now = data.now
      items = data.items
      status = "ready"
    } catch {
      if (status !== "ready") status = "failed"
    }
  }

  async function loadPeek(quiet = false) {
    const target = open
    if (!target) return
    if (!quiet) peekStatus = "loading"
    try {
      const response = await fetch(`/api/messages/peek?${target.query}`, { headers: { accept: "application/json" } })
      if (!response.ok) throw new Error(String(response.status))
      const data = (await response.json()) as Peek & { now: number }
      if (open !== target) return
      const grew = (data.messages.at(-1)?.id ?? 0) !== (peek?.messages.at(-1)?.id ?? 0)
      peek = data
      peekStatus = "ready"
      if (data.unreadUpTo) void markRead(data.href, data.unreadUpTo)
      if (grew) {
        await tick()
        scrollToNewest()
      }
    } catch {
      if (!quiet) peekStatus = "failed"
    }
  }

  // Opening a conversation reads it, through the thread page's own action.
  async function markRead(href: string, upTo: number) {
    const form = new FormData()
    form.set("upTo", String(upTo))
    await fetch(`${href}?/read`, { method: "POST", body: form, headers: { "x-sveltekit-action": "true" } })
    items = items.map((item) => (hrefOf(item) === href ? { ...item, unread: false } : item))
    await pulse.refresh()
  }

  function scrollToNewest() {
    const list = panel?.querySelector(".fh-pm-peek-thread")
    list?.scrollTo({ top: list.scrollHeight })
  }

  async function openConversation(item: Conversation) {
    open = { key: keyOf(item), query: queryOf(item) }
    peek = null
    draft = ""
    sendProblem = null
    await tick()
    panel?.querySelector<HTMLElement>(".fh-pm-back")?.focus()
    await loadPeek()
  }

  async function back() {
    const key = open?.key
    open = null
    peek = null
    void loadList()
    await tick()
    panel?.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus()
  }

  async function send(event: SubmitEvent) {
    event.preventDefault()
    if (!peek || sending || !draft.trim()) return
    sending = true
    sendProblem = null
    try {
      const form = new FormData()
      form.set("body", draft)
      const response = await fetch(`${peek.href}?/send`, {
        method: "POST",
        body: form,
        headers: { "x-sveltekit-action": "true" },
      })
      const result = (await response.json()) as { type: string }
      if (result.type !== "success") throw new Error(result.type)
      draft = ""
      await loadPeek(true)
    } catch {
      sendProblem = draft.length > MESSAGE_MAX ? m.thread_problem_too_long() : m.messages_peek_send_failed()
    } finally {
      sending = false
    }
  }

  // A plain click on a row opens it here; a modified click (new tab) and
  // no JavaScript follow the link to the full thread.
  function onrowclick(event: MouseEvent, item: Conversation) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    void openConversation(item)
  }

  // While a conversation is open and the page visible, look for new messages.
  $effect(() => {
    if (!open) return
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void loadPeek(true)
    }, THREAD_POLL_MS)
    return () => clearInterval(timer)
  })

  let isOpen = $state(false)
  function ontoggle(event: ToggleEvent) {
    isOpen = event.newState === "open"
    if (isOpen) void loadList()
    else {
      // Next time it opens on the list again.
      open = null
      peek = null
    }
  }

  // A link inside an open popover doesn't close it, and client-side navigation
  // keeps it on screen: close it on the way out.
  function onclick(event: MouseEvent) {
    if (event.defaultPrevented || !(event.target as Element).closest("a")) return
    ;(event.currentTarget as HTMLElement).hidePopover()
  }

  const time = (at: number) => shortTime(at, peek?.now ?? now, getLocale())
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<div
  {id}
  bind:this={panel}
  popover="auto"
  role="dialog"
  tabindex="-1"
  aria-label={m.messages_title()}
  class="ui-menu ui-align-end fh-pm-menu"
  {ontoggle}
  {onclick}
>
  {#if open}
    <div class="fh-pm-peek">
      <div class="fh-pm-peek-head">
        <Button class="fh-pm-back" type="button" size="small" variant="transparent" onclick={back}>
          <span aria-hidden="true">←</span><span class="ui-text">{m.messages_peek_back()}</span>
        </Button>
        {#if peek}
          <h2 class="fh-pm-peek-title">
            <UserAvatar name={peek.title} size="small" avatarKey={peek.avatarKey} />
            <span>{peek.title}</span>
          </h2>
        {/if}
      </div>

      {#if peekStatus === "ready" && peek}
        <div class="fh-pm-peek-thread">
          {#if peek.messages.length}
            <Messages aria-label={m.thread_title({ name: peek.title })}>
              {#each peek.messages as message, i (message.id)}
                {@const previous = peek.messages[i - 1]}
                <Message
                  outgoing={message.fromMe}
                  newAuthor={!previous || previous.fromMe !== message.fromMe || previous.author !== message.author}
                  author={message.fromMe ? m.thread_you() : (message.author ?? m.former_member())}
                  datetime={new Date(message.createdAt).toISOString()}
                  time={time(message.createdAt)}
                >
                  <RichText text={message.body} />
                </Message>
              {/each}
            </Messages>
          {:else}
            <p class="fh-muted fh-pm-note">{m.thread_empty()}</p>
          {/if}
        </div>

        {#if peek.canSend}
          <form class="ui-form fh-comment-form fh-pm-reply" onsubmit={send}>
            <Textarea
              label={m.thread_label({ name: peek.title })}
              hideLabel
              placeholder={m.thread_label({ name: peek.title })}
              name="body"
              maxlength={MESSAGE_MAX}
              rows={1}
              autoFit
              required
              bind:value={draft}
              error={!!sendProblem}
              endText={sendProblem ?? undefined}
              onkeydown={(event: KeyboardEvent) => {
                // Enter sends, Shift+Enter is a new line (it's a chat box).
                if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
                  event.preventDefault()
                  ;(event.currentTarget as HTMLElement).closest("form")?.requestSubmit()
                }
              }}
            />
            <Button type="submit" size="small" variant="filled" color="primary" disabled={sending}>
              <Icon name="send" /><span class="ui-sr-only">{m.thread_send()}</span>
            </Button>
          </form>
        {/if}
        <div class="fh-pm-foot">
          <Button href={peek.href} size="small" variant="transparent">{m.messages_peek_full()} →</Button>
        </div>
      {:else if peekStatus === "failed"}
        <p class="fh-error fh-pm-note">{m.messages_peek_failed()}</p>
      {:else}
        <p class="fh-muted fh-pm-note" aria-busy="true">{m.loading()}</p>
      {/if}
    </div>
  {:else}
    {#if status === "ready" && items.length}
      <List variant="transparent" class="fh-pm-list">
        {#each items as item (keyOf(item))}
          <ListItem
            href={hrefOf(item)}
            data-key={keyOf(item)}
            data-unread={item.unread ? "" : undefined}
            onclick={(event: MouseEvent) => onrowclick(event, item)}
            label={nameOf(item)}
            description={lastLine(item)}
          >
            {#snippet start()}
              <UserAvatar
                name={nameOf(item)}
                size="small"
                avatarKey={item.type === "pm" ? item.other.avatarKey : null}
              />
            {/snippet}
            {#snippet end()}
              <span class="fh-muted"><RelativeTime time={item.updatedAt} {now} /></span>
              {#if item.unread}<span class="fh-dot"><span class="ui-sr-only">{m.messages_unread()}</span></span>{/if}
            {/snippet}
          </ListItem>
        {/each}
      </List>
    {:else if status === "ready"}
      <p class="fh-muted fh-pm-note">{m.messages_empty()}</p>
    {:else if status === "failed"}
      <p class="fh-error fh-pm-note">{m.messages_peek_failed()}</p>
    {:else}
      <p class="fh-muted fh-pm-note" aria-busy="true">{m.loading()}</p>
    {/if}
    <div class="fh-pm-foot">
      <Button href="/messages" size="small" variant="transparent">{m.messages_see_all()} →</Button>
    </div>
  {/if}
</div>
