<!--
  A group chat, in the chat view's pane: the conversation (with lines for who
  joined, left or renamed it) and a reply box with @mention suggestions
  (Enter sends). The members and the group's settings (rename, add people,
  leave) are in a details drawer.
-->
<script lang="ts">
  import {
    Button,
    Drawer,
    DrawerContent,
    DrawerHeader,
    DrawerTitle,
    Field,
    FieldLegend,
    Fieldset,
    Message,
    MessageList,
  } from "opui-css/svelte"
  import { onDestroy, untrack } from "svelte"
  import { enhance } from "$app/forms"
  import { invalidate } from "$app/navigation"
  import { enterSends, excerpt, typingPinger, typingText } from "#lib/client/chat.svelte.ts"
  import { swallowClickThrough } from "#lib/client/click-through.ts"
  import { longPress } from "#lib/client/long-press.ts"
  import { mentionAutocomplete } from "#lib/client/mention-autocomplete.ts"
  import { pulse } from "#lib/client/pulse.svelte.ts"
  import { keepFocus, withToast } from "#lib/client/toast.ts"
  import ChatPane from "#lib/components/ChatPane.svelte"
  import Icon from "#lib/components/Icon.svelte"
  import MessageActions, { MESSAGE_ACTIONS_ID, type PickedMessage } from "#lib/components/MessageActions.svelte"
  import ReactionBar from "#lib/components/ReactionBar.svelte"
  import RichText from "#lib/components/RichText.svelte"
  import GroupFaces from "#lib/components/GroupFaces.svelte"
  import PersonPick from "#lib/components/PersonPick.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { GROUP_NAME_MAX, roomLeft } from "#lib/domain/groups.ts"
  import { MESSAGE_MAX } from "#lib/domain/messages.ts"
  import { shortTime } from "#lib/domain/time.ts"
  import { describedBy } from "#lib/field.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data, form } = $props()

  const INFO = "fh-chat-info"
  type Item = (typeof data.messages)[number]
  const time = (at: number) => shortTime(at, data.now, getLocale())
  const formerName = m.former_member()
  const nameOf = (person: { displayName: string; active: boolean }) => (person.active ? person.displayName : formerName)

  /** "Anna och Erik", "Anna, Erik och Cia". */
  function list(names: string[]) {
    return new Intl.ListFormat(getLocale() === "sv" ? "sv-SE" : "en-GB", { type: "conjunction" }).format(names)
  }

  function lineText(item: Item): string {
    const actor = nameOf(item.sender)
    const ids = ((item.data as { userIds?: number[] } | null)?.userIds ?? []).filter((id) => data.names[id])
    const people = list(ids.map((id) => (data.names[id].status === "active" ? data.names[id].displayName : formerName)))
    switch (item.kind) {
      case "created":
        return m.group_line_created({ actor, people })
      case "added":
        return m.group_line_added({ actor, people })
      case "left":
        return m.group_line_left({ actor })
      case "renamed":
        return m.group_line_renamed({ actor, name: String((item.data as { name?: string } | null)?.name ?? "") })
      default:
        return ""
    }
  }

  // Mark what's shown as read (and refresh the badge and the inbox's dot).
  let lastMarked = 0
  async function markRead(upTo: number | null) {
    if (!upTo || upTo <= lastMarked) return
    lastMarked = upTo
    const body = new FormData()
    body.set("upTo", String(upTo))
    await fetch("?/read", { method: "POST", body, headers: { "x-sveltekit-action": "true" } })
    await Promise.all([pulse.refresh(), invalidate("pm:inbox")])
  }
  $effect(() => {
    void markRead(data.unreadUpTo)
  })

  // Say what's new from others (the list itself isn't a live region).
  let announced = $state("")
  let newestSeen = 0
  $effect(() => {
    const newest = data.messages.at(-1)?.id ?? 0
    untrack(() => {
      if (newestSeen && newest > newestSeen) {
        const fresh = data.messages.filter((message) => message.id > newestSeen && !message.fromMe && message.body !== "")
        if (fresh.length === 1) announced = m.thread_new_from({ name: nameOf(fresh[0].sender), body: excerpt(fresh[0].body ?? "", 100) })
        else if (fresh.length > 1) announced = m.thread_new_count({ count: fresh.length })
      }
      newestSeen = newest
    })
  })

  // The "new since you last looked" line: above the first message from
  // others past where your reading stopped, as it was when you opened the
  // chat (reading it moves the pointer, the line stays put).
  const dividerBefore = untrack(() => data.messages.find((message) => !message.fromMe && message.kind === "text" && message.id > data.readUpTo)?.id ?? null)

  // Tell the others you're typing (and stop when you leave).
  const typer = typingPinger()
  onDestroy(() => typer.stop())

  const newest = $derived.by(() => {
    const last = data.messages.at(-1)
    return last ? { id: last.id, fromMe: last.fromMe } : null
  })
  const texts = $derived(data.messages.filter((message) => message.kind === "text"))
  const sendProblem = $derived(form && "body" in form ? form.problem : null)
  const settingsProblem = $derived(form && "problem" in form && !("body" in form) ? form.problem : null)
  const sendProblemText = $derived(
    sendProblem === "too_long" ? m.thread_problem_too_long() : sendProblem ? m.wall_problem_empty() : undefined,
  )

  // A settings form that failed without JavaScript comes back as a new page:
  // open the drawer again, so the problem is where it was.
  $effect(() => {
    if (!settingsProblem) return
    const drawer = document.getElementById(INFO)
    if (drawer instanceof HTMLDialogElement && !drawer.open) drawer.showModal()
  })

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
  let bodyText = $state(untrack(() => sendProblem ? (form?.body ?? "") : ""))
</script>

<svelte:head>
  <title>{data.group.name} · {m.site_name()}</title>
</svelte:head>

<ChatPane
  {newest}
  typing={typingText(data.typing)}
  older={data.more ? `?before=${data.messages[0]?.id}` : null}
  info={INFO}
  infoLabel={m.group_settings()}
>
  {#snippet head()}
    <GroupFaces
      name={data.group.name}
      faces={data.members.filter((member) => member.id !== data.user?.id && member.active)}
    />
    <hgroup class="fh-chat-title-group">
      <h1 class="fh-chat-title">{data.group.name}</h1>
      <p class="fh-muted">{m.group_member_count({ count: data.members.length })}</p>
    </hgroup>
  {/snippet}

  {#if data.messages.length}
    <!-- Hold (or right-click) a bubble for its sheet; MessageList doesn't pass attachments on. -->
    <div class="fh-message-hold" {@attach hold}>
    <MessageList aria-label={data.group.name}>
      {#each data.messages as message, i (message.id)}
        {#if message.id === dividerBefore}
          <li class="fh-new-divider"><span>{m.chat_new_divider()}</span></li>
        {/if}
        {#if message.kind !== "text"}
          <li class="fh-group-line fh-muted" id="s-{message.id}"><span class="ui-sr-only">{m.group_line_prefix()} </span>{lineText(message)}</li>
        {:else}
          {@const previous = data.messages[i - 1]}
          {@const newAuthor = !previous || previous.kind !== "text" || previous.sender.id !== message.sender.id}
          <Message
            outgoing={message.fromMe}
            {newAuthor}
            author={message.fromMe ? m.thread_you() : nameOf(message.sender)}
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
                  back="/groups/{data.group.id}#s-{message.id}"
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
                {#if data.seen && message.id === data.seen.id && data.seen.by.length}
                  <span class="fh-muted fh-seen">{m.group_seen_by({ names: list(data.seen.by) })} ✓</span>
                {/if}
              </div>
            {/snippet}
          </Message>
        {/if}
      {/each}
    </MessageList>
    </div>
  {/if}
  {#if !texts.length}
    <p class="fh-muted fh-chat-empty">{m.thread_empty()}</p>
  {/if}

  {#snippet composer()}
    <p class="ui-sr-only" role="status">{announced}</p>
    <form method="post" action="?/send" class="ui-form fh-composer fh-comment-form" onsubmit={typer.sent} use:enhance={keepFocus({ focus: (form) => form.querySelector("textarea") })}>
      <!-- Send sits inside the field (its end part); the hidden label names the field alone. -->
      <Field for="fh-group-body" label={m.group_write({ name: data.group.name })} hideLabel endText={sendProblemText}>
        <textarea
          id="fh-group-body"
          placeholder={m.group_write({ name: data.group.name })}
          name="body"
          maxlength={MESSAGE_MAX}
          rows={1}
          required
          bind:value={bodyText}
          defaultValue={sendProblem ? (form?.body ?? "") : ""}
          aria-invalid={sendProblem ? "true" : undefined}
          aria-describedby={describedBy("fh-group-body", { "end-text": sendProblemText })}
          onkeydown={enterSends}
          oninput={typer.oninput}
          {@attach mentionAutocomplete()}
        ></textarea>
        {#snippet end()}
          <Button type="submit" variant="filled" color="primary" round aria-label={m.thread_send()} title={m.thread_send()}>
            <Icon name="send" />
          </Button>
        {/snippet}
      </Field>
    </form>
  {/snippet}
</ChatPane>

<Drawer id={INFO} side="inline-end" class="fh-chat-info" closeOnNavigate oncancel={swallowClickThrough}>
  <DrawerHeader closeButton closeLabel={m.close()}>
    <DrawerTitle>{m.group_settings()}</DrawerTitle>
  </DrawerHeader>
  <DrawerContent>
    <div class="ui-layout-column">
      <section class="ui-layout-column" aria-labelledby="fh-group-members-title">
        <h3 id="fh-group-members-title">{m.group_members()} ({data.members.length})</h3>
        <ul class="fh-group-members">
          {#each data.members as member (member.id)}
            <li>
              <UserAvatar name={member.displayName} size="small" avatarKey={member.avatarKey} href={member.active ? `/u/${member.username}` : undefined} decorative={member.active} />
              {#if member.active}<a href="/u/{member.username}">{member.displayName}</a>{:else}<span>{formerName}</span>{/if}
            </li>
          {/each}
        </ul>
      </section>

      <form method="post" action="?/rename" class="ui-form" use:enhance={withToast(m.group_renamed, { reset: false })}>
        <Field for="fh-group-name" label={m.group_name()} endText={settingsProblem === "bad_name" ? m.group_problem_name() : undefined}>
          <input
            id="fh-group-name"
            name="name"
            maxlength={GROUP_NAME_MAX}
            required
            defaultValue={data.group.name}
            aria-invalid={settingsProblem === "bad_name" ? "true" : undefined}
            aria-describedby={describedBy("fh-group-name", { "end-text": settingsProblem === "bad_name" })}
          />
        </Field>
        <Button type="submit" variant="outlined">{m.group_rename()}</Button>
      </form>

      {#if data.addable.length && roomLeft(data.members.length)}
        <form method="post" action="?/add" class="ui-form" use:enhance={withToast(m.group_added)}>
          <Fieldset aria-describedby={settingsProblem === "too_many" || settingsProblem === "none" ? "group-add-problem" : undefined}>
            <FieldLegend>{m.group_add()}</FieldLegend>
            {#if settingsProblem === "too_many" || settingsProblem === "none"}
              <p class="fh-error" id="group-add-problem">{settingsProblem === "too_many" ? m.group_problem_too_many({ max: data.members.length + roomLeft(data.members.length) }) : m.group_problem_none()}</p>
            {/if}
            <ul class="fh-pick-list">
              {#each data.addable as person (person.id)}
                <li><PersonPick {person} /></li>
              {/each}
            </ul>
          </Fieldset>
          <Button type="submit" variant="outlined">{m.group_add_button()}</Button>
        </form>
      {/if}

      <form method="post" action="?/leave" use:enhance={withToast(m.group_left, { confirm: m.group_leave_confirm })}>
        <Button type="submit" variant="outlined" color="critical">{m.group_leave()}</Button>
      </form>
    </div>
  </DrawerContent>
</Drawer>

<MessageActions {picked} />
