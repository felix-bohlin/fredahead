<!--
  A private chat, in the chat view's pane: the messages, a reply box (Enter
  sends) and a details drawer (their profile, or a group with them).
-->
<script lang="ts">
  import { Button, Drawer, DrawerContent, DrawerHeader, DrawerTitle, Field, Message, MessageList, toast } from "opui-css/svelte"
  import type { SubmitFunction } from "$app/forms"
  import { onDestroy, untrack } from "svelte"
  import { enhance } from "$app/forms"
  import { invalidate } from "$app/navigation"
  import { enterSends, excerpt, typingPinger, typingText, newChat } from "#lib/client/chat.svelte.ts"
  import { swallowClickThrough } from "#lib/client/click-through.ts"
  import { feelKnuff } from "#lib/client/knuff.ts"
  import { once } from "#lib/client/once.ts"
  import { longPress } from "#lib/client/long-press.ts"
  import { pulse } from "#lib/client/pulse.svelte.ts"
  import { confirmToast, keepFocus, withToast } from "#lib/client/toast.ts"
  import ChatPane from "#lib/components/ChatPane.svelte"
  import Icon from "#lib/components/Icon.svelte"
  import MessageActions, { MESSAGE_ACTIONS_ID, type PickedMessage } from "#lib/components/MessageActions.svelte"
  import ReactionBar from "#lib/components/ReactionBar.svelte"
  import RichText from "#lib/components/RichText.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { MESSAGE_MAX } from "#lib/domain/messages.ts"
  import { shortTime } from "#lib/domain/time.ts"
  import { describedBy } from "#lib/field.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data, form } = $props()
  const problemText = $derived(
    form?.problem === "too_long" ? m.thread_problem_too_long() : form?.problem ? m.wall_problem_empty() : undefined,
  )

  const INFO = "fh-chat-info"
  const time = (at: number) => shortTime(at, data.now, getLocale())

  // Mark what's shown as read (and refresh the badge and the inbox's dot).
  let lastMarked = 0
  async function markRead(upTo: number | null) {
    if (!upTo || upTo <= lastMarked) return
    lastMarked = upTo
    const form = new FormData()
    form.set("upTo", String(upTo))
    await fetch("?/read", { method: "POST", body: form, headers: { "x-sveltekit-action": "true" } })
    await Promise.all([pulse.refresh(), invalidate("pm:inbox")])
  }
  $effect(() => {
    void markRead(data.unreadUpTo)
  })

  // Say what's new from them (the list itself isn't a live region).
  let announced = $state("")
  let newestSeen = 0
  $effect(() => {
    const newest = data.messages.at(-1)?.id ?? 0
    untrack(() => {
      if (newestSeen && newest > newestSeen) {
        const fresh = data.messages.filter((message) => message.id > newestSeen && !message.fromMe && message.body !== "")
        if (fresh.length === 1) announced = m.thread_new_from({ name: data.other.displayName, body: excerpt(fresh[0].body, 100) })
        else if (fresh.length > 1) announced = m.thread_new_count({ count: fresh.length })
      }
      newestSeen = newest
    })
  })

  // Knuff: theirs shakes this chat once (it arrives with the thread's refresh).
  $effect(() => {
    const at = data.knuff
    if (!at) return
    untrack(() => {
      if (feelKnuff(data.other.username, at, document.querySelector(".fh-chat-thread")))
        toast.info(m.knuff_got({ name: data.other.displayName }))
    })
  })
  const sendKnuff: SubmitFunction = once(() => async ({ result }) => {
    if (result.type === "success") {
      // Your own line shows in the thread right away.
      await invalidate("pm:thread")
      confirmToast(m.knuff_sent({ name: data.other.displayName }))
    }
    else if (result.type === "failure") toast.warning(m.knuff_wait())
  })

  // The "new since you last looked" line: above the first message from
  // others past where your reading stopped, as it was when you opened the
  // chat (reading it moves the pointer, the line stays put).
  const dividerBefore = untrack(() => data.messages.find((message) => !message.fromMe && message.id > data.readUpTo)?.id ?? null)

  // Tell the others you're typing (and stop when you leave).
  const typer = typingPinger()
  onDestroy(() => typer.stop())

  // Messages and Knuff lines in one timeline (their ids sort by time).
  const timeline = $derived(
    [
      ...data.messages.map((message) => ({ id: message.id, message, knuff: null })),
      ...data.knuffs.map((knuff) => ({ id: knuff.id, message: null, knuff })),
    ].sort((a, b) => a.id - b.id),
  )

  const newest = $derived.by(() => {
    const last = timeline.at(-1)
    return last ? { id: last.id, fromMe: (last.message ?? last.knuff)?.fromMe ?? false } : null
  })

  function groupWithThem() {
    ;(document.getElementById(INFO) as HTMLDialogElement | null)?.close()
    newChat.open("group", [data.other.id])
  }

  // One message's sheet (copy, delete): hold a bubble, right-click it, or its ··· button.
  let picked = $state<PickedMessage | null>(null)
  // `released`: a held press opens the sheet once the finger (or button) is
  // up, or the release itself would dismiss it as a tap outside.
  async function pick(id: number, released?: Promise<void>) {
    const message = data.messages.find((one) => one.id === id)
    if (!message || !message.body) return
    picked = { id, body: message.body, fromMe: message.fromMe, time: time(message.createdAt) }
    await released
    ;(document.getElementById(MESSAGE_ACTIONS_ID) as HTMLDialogElement | null)?.showModal()
  }
  const hold = longPress(".ui-message > .ui-content", (bubble, released) => {
    const id = Number(bubble.closest(".ui-message")?.id.slice(2))
    if (id) void pick(id, released)
  })
  // Bound so the server renders it and text typed before hydration stays;
  // defaultValue is where a form reset goes back to.
  let bodyText = $state(untrack(() => form?.body ?? ""))
</script>

<svelte:head>
  <title>{m.thread_title({ name: data.other.displayName })} · {m.site_name()}</title>
</svelte:head>

<ChatPane
  {newest}
  typing={typingText(data.typing)}
  direct
  older={data.more ? `?before=${data.messages[0]?.id}` : null}
  info={INFO}
  infoLabel={m.chat_info()}
>
  {#snippet head()}
    <UserAvatar name={data.other.displayName} size="small" avatarKey={data.other.avatarKey} href="/u/{data.other.username}" />
    <h1 class="fh-chat-title">{data.other.displayName}</h1>
    {#if data.other.canReceive && data.messages.length}
      <form method="post" action="?/knuff" class="fh-knuff" use:enhance={sendKnuff}>
        <Button type="submit" size="small" variant="tonal">
          <span aria-hidden="true">📳</span>
          <span class="ui-text">{m.knuff()}<span class="ui-sr-only"> {m.knuff_to({ name: data.other.displayName })}</span></span>
        </Button>
      </form>
    {/if}
  {/snippet}

  {#if timeline.length}
    <!-- Hold (or right-click) a bubble for its sheet; MessageList doesn't pass attachments on. -->
    <div class="fh-message-hold" {@attach hold}>
    <!-- A 1:1 chat: who wrote a bubble is plain from its side, so OPUI's
         `direct` hides the names (kept for screen readers) and avatars. -->
    <MessageList direct aria-label={m.thread_title({ name: data.other.displayName })}>
      {#each timeline as entry, i (entry.id)}
        {#if entry.knuff}
          <li class="fh-group-line fh-muted" id="k-{entry.knuff.id}">
            <span class="ui-sr-only">{m.group_line_prefix()} </span>{entry.knuff.fromMe
              ? m.knuff_line_mine()
              : m.knuff_got({ name: data.other.displayName })} · {time(entry.knuff.createdAt)}
          </li>
        {:else if entry.message}
        {@const message = entry.message}
        {#if message.id === dividerBefore}
          <li class="fh-new-divider"><span>{m.chat_new_divider()}</span></li>
        {/if}
        {@const previous = timeline[i - 1]}
        {@const newAuthor = !previous?.message || previous.message.senderId !== message.senderId}
        <Message
          outgoing={message.fromMe}
          {newAuthor}
          author={message.fromMe ? m.thread_you() : data.other.displayName}
          datetime={new Date(message.createdAt).toISOString()}
          time={time(message.createdAt)}
          id="s-{message.id}"
        >
          <RichText text={message.body} />
          {#snippet bottom()}
            <div class="fh-message-tools">
              <ReactionBar
                subjectId={message.id}
                counts={message.reactionCounts}
                mine={message.mine}
                back="/messages/{data.other.username}#s-{message.id}"
                oneTap={false}
              />
              <Button type="button" size="x-small" variant="transparent" round class="fh-js-only fh-message-more" aria-label={m.message_more({ time: time(message.createdAt) })} title={m.message_more({ time: time(message.createdAt) })} onclick={() => pick(message.id)}>
                <Icon name="more" />
              </Button>
              {#if message.fromMe}
                <!-- Without JavaScript (no sheet): delete right here. -->
                <form method="post" action="?/delete" class="fh-nojs-only" use:enhance={withToast(m.thread_deleted, { confirm: m.thread_delete_confirm })}>
                  <input type="hidden" name="id" value={message.id} />
                  <Button type="submit" size="x-small" variant="transparent">{m.delete()}<span class="ui-sr-only"> {m.message_from_time({ time: time(message.createdAt) })}</span></Button>
                </form>
              {/if}
              {#if message.id === data.seenId}<span class="fh-muted fh-seen">{m.thread_seen()} ✓</span>{/if}
            </div>
          {/snippet}
        </Message>
        {/if}
      {/each}
    </MessageList>
    </div>
  {:else}
    <p class="fh-muted fh-chat-empty">{m.thread_empty()}</p>
  {/if}

  {#snippet composer()}
    {#if data.other.canReceive}
      <p class="ui-sr-only" role="status">{announced}</p>
      <!-- Without JavaScript, how the Knuff went. -->
      {#if form && "knuffProblem" in form}<p class="fh-muted">{m.knuff_wait()}</p>{/if}
      {#if form && "knuff" in form}<p class="fh-muted">{m.knuff_sent({ name: data.other.displayName })}</p>{/if}
      <form method="post" action="?/send" class="ui-form fh-composer fh-comment-form" onsubmit={typer.sent} use:enhance={keepFocus({ focus: (form) => form.querySelector("textarea") })}>
        <!-- Send sits inside the field (its end part); the hidden label names
             the field alone. -->
        <Field for="fh-thread-body" label={m.thread_label({ name: data.other.displayName })} hideLabel endText={problemText}>
          <textarea
            id="fh-thread-body"
            placeholder={m.thread_label({ name: data.other.displayName })}
            name="body"
            maxlength={MESSAGE_MAX}
            rows={1}
            required
            bind:value={bodyText}
            defaultValue={form?.body ?? ""}
            aria-invalid={form?.problem ? "true" : undefined}
            aria-describedby={describedBy("fh-thread-body", { "end-text": problemText })}
            onkeydown={enterSends}
            oninput={typer.oninput}
          ></textarea>
          {#snippet end()}
            <Button type="submit" variant="filled" color="primary" round aria-label={m.thread_send()} title={m.thread_send()}>
              <Icon name="send" />
            </Button>
          {/snippet}
        </Field>
      </form>
    {:else}
      <p class="fh-muted">{m.thread_unavailable({ name: data.other.displayName })}</p>
    {/if}
  {/snippet}
</ChatPane>

<Drawer id={INFO} side="inline-end" class="fh-chat-info" closeOnNavigate oncancel={swallowClickThrough}>
  <DrawerHeader closeButton closeLabel={m.close()}>
    <DrawerTitle>{m.chat_info()}</DrawerTitle>
  </DrawerHeader>
  <DrawerContent>
    <div class="ui-layout-column fh-chat-info-who">
      <UserAvatar name={data.other.displayName} size="large" avatarKey={data.other.avatarKey} />
      <p class="fh-chat-info-name">{data.other.displayName}</p>
      <Button href="/u/{data.other.username}" variant="outlined">{m.chat_profile()}</Button>
      {#if data.other.canReceive}
        <Button type="button" variant="tonal" onclick={groupWithThem}>
          <Icon name="people" /><span class="ui-text">{m.chat_group_with({ name: data.other.displayName })}</span>
        </Button>
      {/if}
    </div>
  </DrawerContent>
</Drawer>

<MessageActions {picked} />
