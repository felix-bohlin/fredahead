<!--
  The header's messages popover: an OPUI Popover with a transparent Card in
  it for the header, content and actions. Two views in one panel: the newest
  conversations, and one of them opened right here (the latest messages and a
  quick reply). It's a non-modal dialog named by its heading, which follows
  the view. Back returns to the list; "All messages" goes to /messages.
  Without JavaScript the rows are plain links to the thread pages.
-->
<script lang="ts">
  import {
    Button,
    Card,
    CardActions,
    CardContent,
    CardHeader,
    Field,
    List,
    ListItem,
    Message,
    MessageList,
    Popover,
  } from "opui-css/svelte"
  import { tick } from "svelte"
  import { enterSends, hrefOf, keyOf, nameOf, rowLine } from "#lib/client/chat.svelte.ts"
  import { pulse } from "#lib/client/pulse.svelte.ts"
  import Icon from "#lib/components/Icon.svelte"
  import SkeletonRows from "#lib/components/SkeletonRows.svelte"
  import RelativeTime from "#lib/components/RelativeTime.svelte"
  import RichText from "#lib/components/RichText.svelte"
  import GroupFaces from "#lib/components/GroupFaces.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { MESSAGE_MAX, THREAD_POLL_MS } from "#lib/domain/messages.ts"
  import { shortTime } from "#lib/domain/time.ts"
  import { describedBy } from "#lib/field.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"
  import type { Conversation, Peek } from "#lib/server/services/inbox.ts"

  let { id }: { id: string } = $props()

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
  const replyId = $derived(`${id}-reply`)
  const titleId = $derived(`${id}-title`)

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
    const list = document.getElementById(id)?.querySelector(".fh-pm-thread")
    list?.scrollTo({ top: list.scrollHeight })
  }

  const queryOf = (item: Conversation) => (item.type === "pm" ? `with=${item.other.username}` : `group=${item.id}`)

  async function openConversation(item: Conversation) {
    open = { key: keyOf(item), query: queryOf(item) }
    peek = null
    draft = ""
    sendProblem = null
    await tick()
    document.getElementById(id)?.querySelector<HTMLElement>(".fh-pm-back")?.focus()
    await loadPeek()
  }

  async function back() {
    const key = open?.key
    open = null
    peek = null
    void loadList()
    await tick()
    document.getElementById(id)?.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus()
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


<Popover {id} align="end" role="dialog" aria-labelledby={titleId} class="fh-pm-menu" tabindex={-1} {ontoggle} {onclick}>
  <Card variant="transparent" class="fh-pm-card">
    {#if open}
      <CardHeader as="div" class="fh-pm-head">
        <Button class="fh-pm-back" type="button" size="small" variant="transparent" onclick={back}>
          <span aria-hidden="true">←</span><span class="ui-text">{m.messages_peek_back()}</span>
        </Button>
        <hgroup>
          <h2 id={titleId} class="fh-pm-title">
            {#if peek}
              <UserAvatar name={peek.title} size="small" avatarKey={peek.avatarKey} />
              <span>{peek.title}</span>
            {:else}
              <span>{m.messages_title()}</span>
            {/if}
          </h2>
        </hgroup>
      </CardHeader>

      {#if peekStatus === "ready" && peek}
        <CardContent class="fh-pm-thread">
          {#if peek.messages.length}
            <MessageList direct={peek.href.startsWith("/messages/")} aria-label={m.thread_title({ name: peek.title })}>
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
            </MessageList>
          {:else}
            <p class="fh-muted">{m.thread_empty()}</p>
          {/if}
        </CardContent>

        <CardActions class="fh-pm-foot">
          {#if peek.canSend}
            <form class="ui-form fh-comment-form fh-pm-reply" onsubmit={send}>
              <!-- Send inside the field's end part; the hidden label names the field alone. -->
              <Field for={replyId} label={m.thread_label({ name: peek.title })} hideLabel endText={sendProblem ?? undefined}>
                <textarea
                  id={replyId}
                  placeholder={m.thread_label({ name: peek.title })}
                  name="body"
                  maxlength={MESSAGE_MAX}
                  rows={1}
                  required
                  bind:value={draft}
                  aria-invalid={sendProblem ? "true" : undefined}
                  aria-describedby={describedBy(replyId, { "end-text": sendProblem })}
                  onkeydown={enterSends}
                ></textarea>
                {#snippet end()}
                  <Button type="submit" variant="filled" color="primary" round disabled={sending} aria-label={m.thread_send()} title={m.thread_send()}>
                    <Icon name="send" />
                  </Button>
                {/snippet}
              </Field>
            </form>
          {/if}
          <Button href={peek.href} size="small" variant="transparent">{m.messages_peek_full()} →</Button>
        </CardActions>
      {:else if peekStatus === "failed"}
        <CardContent><p class="fh-error">{m.messages_peek_failed()}</p></CardContent>
      {:else}
        <CardContent><SkeletonRows /></CardContent>
      {/if}
    {:else}
      <CardHeader>
        <h2 id={titleId}>{m.messages_title()}</h2>
      </CardHeader>
      {#if status === "ready" && items.length}
        <!-- Straight in the card, not in CardContent: rows run edge to edge. -->
        <List variant="transparent" class="fh-pm-list">
          {#each items as item (keyOf(item))}
            <ListItem
              href={hrefOf(item)}
              data-key={keyOf(item)}
              data-unread={item.unread ? "" : undefined}
              onclick={(event: MouseEvent) => onrowclick(event, item)}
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
                <span class="fh-muted"><RelativeTime time={item.updatedAt} {now} /></span>
                {#if item.unreadCount}
                  <span class="fh-count"><span aria-hidden="true">{item.unreadCount > 9 ? "9+" : item.unreadCount}</span><span class="ui-sr-only">{m.nav_unread({ count: item.unreadCount })}</span></span>
                {:else if item.unread}<span class="fh-dot"><span class="ui-sr-only">{m.messages_unread()}</span></span>{/if}
              {/snippet}
            </ListItem>
          {/each}
        </List>
      {:else if status === "ready"}
        <CardContent><p class="fh-muted">{m.messages_empty()}</p></CardContent>
      {:else if status === "failed"}
        <CardContent><p class="fh-error">{m.messages_peek_failed()}</p></CardContent>
      {:else}
        <CardContent><SkeletonRows /></CardContent>
      {/if}
      <CardActions class="fh-pm-foot">
        <Button href="/messages" size="small" variant="transparent">{m.messages_see_all()} →</Button>
      </CardActions>
    {/if}
  </Card>
</Popover>
