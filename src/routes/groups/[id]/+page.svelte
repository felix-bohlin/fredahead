<!--
  A group chat: the members, the conversation (with lines for who joined,
  left or renamed it), and a composer with @mention suggestions. Refreshes
  every few seconds while visible, like a private thread.
-->
<script lang="ts">
  import {
    Accordion,
    AccordionContent,
    AccordionSummary,
    Button,
    Checkbox,
    FieldLegend,
    Fieldset,
    Message,
    Messages,
    Textarea,
    TextField,
  } from "opui-css/svelte"
  import { onMount, untrack } from "svelte"
  import { enhance } from "$app/forms"
  import { invalidate } from "$app/navigation"
  import { mentionAutocomplete } from "#lib/client/mention-autocomplete.ts"
  import { pulse } from "#lib/client/pulse.svelte.ts"
  import { withToast, keepFocus } from "#lib/client/toast.ts"
  import ReactionBar from "#lib/components/ReactionBar.svelte"
  import RichText from "#lib/components/RichText.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { GROUP_NAME_MAX, roomLeft } from "#lib/domain/groups.ts"
  import { MESSAGE_MAX, THREAD_POLL_MS } from "#lib/domain/messages.ts"
  import { shortTime } from "#lib/domain/time.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data, form } = $props()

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

  // Mark what's shown as read (and refresh the badge).
  let lastMarked = 0
  async function markRead(upTo: number | null) {
    if (!upTo || upTo <= lastMarked) return
    lastMarked = upTo
    const body = new FormData()
    body.set("upTo", String(upTo))
    await fetch("?/read", { method: "POST", body, headers: { "x-sveltekit-action": "true" } })
    await pulse.refresh()
  }
  $effect(() => {
    void markRead(data.unreadUpTo)
  })

  // While the group is open and visible, look for new messages often.
  onMount(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void invalidate("group:thread")
    }, THREAD_POLL_MS)
    return () => clearInterval(timer)
  })

  let thread = $state<HTMLElement>()
  // As messages arrive: keep the composer (not the last bubble) in view, so
  // the text field never scrolls away while someone types, and say what's
  // new from others (the list itself isn't a live region).
  let announced = $state("")
  let newestSeen = 0
  $effect(() => {
    const newest = data.messages.at(-1)?.id ?? 0
    untrack(() => {
      if (newestSeen && newest > newestSeen) {
        const fresh = data.messages.filter((message) => message.id > newestSeen && !message.fromMe && message.body !== "")
        if (fresh.length === 1) announced = m.thread_new_from({ name: nameOf(fresh[0].sender), body: excerpt(fresh[0].body) })
        else if (fresh.length > 1) announced = m.thread_new_count({ count: fresh.length })
      }
      newestSeen = newest
      thread?.querySelector("form.fh-composer")?.scrollIntoView({ block: "end" })
    })
  })
  const excerpt = (text: string) => (text.length > 100 ? `${text.slice(0, 97).trimEnd()}…` : text)

  const texts = $derived(data.messages.filter((message) => message.kind === "text"))
  const sendProblem = $derived(form && "body" in form ? form.problem : null)
  const settingsProblem = $derived(form && "problem" in form && !("body" in form) ? form.problem : null)
</script>

<svelte:head>
  <title>{data.group.name} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column fh-thread" bind:this={thread}>
  <p><a href="/messages">← {m.messages_title()}</a></p>
  <hgroup>
    <h1 class="fh-thread-title">👥 {data.group.name}</h1>
    <p class="fh-muted">{m.group_member_count({ count: data.members.length })}</p>
  </hgroup>
  <ul class="fh-group-members" aria-label={m.group_members()}>
    {#each data.members as member (member.id)}
      <li>
        <UserAvatar name={member.displayName} size="small" avatarKey={member.avatarKey} href={member.active ? `/u/${member.username}` : undefined} />
        <span>{nameOf(member)}</span>
      </li>
    {/each}
  </ul>

  {#if data.more}
    <Button href="?before={data.messages[0]?.id}" size="small" variant="outlined">{m.thread_older()}</Button>
  {/if}

  {#if texts.length || data.messages.length}
    <Messages aria-label={data.group.name}>
      
        {#each data.messages as message, i (message.id)}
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
                    who={false}
                  />
                  {#if message.fromMe}
                    <form method="post" action="?/delete" use:enhance={withToast(m.thread_deleted, { confirm: m.thread_delete_confirm })}>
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
    </Messages>
  {/if}
  {#if !texts.length}
    <p class="fh-muted">{m.thread_empty()}</p>
  {/if}

  <p class="ui-sr-only" role="status">{announced}</p>
  <form method="post" action="?/send" class="ui-form fh-composer fh-comment-form" use:enhance={keepFocus({ focus: (form) => form.querySelector("textarea") })}>
    <Textarea
      label={m.group_write({ name: data.group.name })}
      hideLabel
      placeholder={m.group_write({ name: data.group.name })}
      name="body"
      maxlength={MESSAGE_MAX}
      rows={1}
      autoFit
      required
      value={sendProblem ? (form?.body ?? "") : ""}
      error={!!sendProblem}
      endText={sendProblem === "too_long" ? m.thread_problem_too_long() : sendProblem ? m.wall_problem_empty() : undefined}
      {@attach mentionAutocomplete()}
    />
    <Button type="submit" variant="filled" color="primary">{m.thread_send()}</Button>
  </form>

  <Accordion variant="outlined" open={!!settingsProblem}>
    <AccordionSummary>{m.group_settings()}</AccordionSummary>
    <AccordionContent>
      <div class="ui-layout-column">
        <form method="post" action="?/rename" class="ui-form" use:enhance={withToast(m.group_renamed, { reset: false })}>
          <TextField
            label={m.group_name()}
            name="name"
            maxlength={GROUP_NAME_MAX}
            required
            value={data.group.name}
            error={settingsProblem === "bad_name"}
            endText={settingsProblem === "bad_name" ? m.group_problem_name() : undefined}
          />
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
                  <li><Checkbox label={person.displayName} name="member" value={String(person.id)} /></li>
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
    </AccordionContent>
  </Accordion>
</main>
