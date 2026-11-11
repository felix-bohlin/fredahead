<script lang="ts">
  import { Button, Message, Messages, Textarea } from "opui-css/svelte"
  import { onMount, untrack } from "svelte"
  import { enhance } from "$app/forms"
  import { invalidate } from "$app/navigation"
  import { pulse } from "#lib/client/pulse.svelte.ts"
  import { withToast, keepFocus } from "#lib/client/toast.ts"
  import ReactionBar from "#lib/components/ReactionBar.svelte"
  import RichText from "#lib/components/RichText.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { MESSAGE_MAX, THREAD_POLL_MS } from "#lib/domain/messages.ts"
  import { shortTime } from "#lib/domain/time.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data, form } = $props()

  const time = (at: number) => shortTime(at, data.now, getLocale())

  // Mark what's shown as read (and refresh the badge).
  let lastMarked = 0
  async function markRead(upTo: number | null) {
    if (!upTo || upTo <= lastMarked) return
    lastMarked = upTo
    const form = new FormData()
    form.set("upTo", String(upTo))
    await fetch("?/read", { method: "POST", body: form, headers: { "x-sveltekit-action": "true" } })
    await pulse.refresh()
  }
  $effect(() => {
    void markRead(data.unreadUpTo)
  })

  // While the thread is open and visible, look for new messages often.
  onMount(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void invalidate("pm:thread")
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
        if (fresh.length === 1) announced = m.thread_new_from({ name: data.other.displayName, body: excerpt(fresh[0].body) })
        else if (fresh.length > 1) announced = m.thread_new_count({ count: fresh.length })
      }
      newestSeen = newest
      thread?.querySelector("form.fh-composer")?.scrollIntoView({ block: "end" })
    })
  })
  const excerpt = (text: string) => (text.length > 100 ? `${text.slice(0, 97).trimEnd()}…` : text)
</script>

<svelte:head>
  <title>{m.thread_title({ name: data.other.displayName })} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column fh-thread" bind:this={thread}>
  <p><a href="/messages">← {m.messages_title()}</a></p>
  <h1 class="fh-thread-title">
    <UserAvatar name={data.other.displayName} size="small" avatarKey={data.other.avatarKey} href="/u/{data.other.username}" />
    {data.other.displayName}
  </h1>

  {#if data.more}
    <Button href="?before={data.messages[0]?.id}" size="small" variant="outlined">{m.thread_older()}</Button>
  {/if}

  {#if data.messages.length}
    <Messages aria-label={m.thread_title({ name: data.other.displayName })}>
      
        {#each data.messages as message, i (message.id)}
          {@const newAuthor = i === 0 || data.messages[i - 1].senderId !== message.senderId}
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
                  who={false}
                />
                {#if message.fromMe}
                  <form method="post" action="?/delete" use:enhance={withToast(m.thread_deleted, { confirm: m.thread_delete_confirm })}>
                    <input type="hidden" name="id" value={message.id} />
                    <Button type="submit" size="x-small" variant="transparent">{m.delete()}<span class="ui-sr-only"> {m.message_from_time({ time: time(message.createdAt) })}</span></Button>
                  </form>
                {/if}
                {#if message.id === data.seenId}<span class="fh-muted fh-seen">{m.thread_seen()} ✓</span>{/if}
              </div>
            {/snippet}
          </Message>
        {/each}
    </Messages>
  {:else}
    <p class="fh-muted">{m.thread_empty()}</p>
  {/if}

  {#if data.other.canReceive}
    <p class="ui-sr-only" role="status">{announced}</p>
    <form method="post" action="?/send" class="ui-form fh-composer fh-comment-form" use:enhance={keepFocus({ focus: (form) => form.querySelector("textarea") })}>
      <Textarea
        label={m.thread_label({ name: data.other.displayName })}
        hideLabel
        placeholder={m.thread_label({ name: data.other.displayName })}
        name="body"
        maxlength={MESSAGE_MAX}
        rows={1}
        autoFit
        required
        value={form?.body ?? ""}
        error={!!form?.problem}
        endText={form?.problem === "too_long" ? m.thread_problem_too_long() : form?.problem ? m.wall_problem_empty() : undefined}
      />
      <Button type="submit" variant="filled" color="primary">{m.thread_send()}</Button>
    </form>
  {:else}
    <p class="fh-muted">{m.thread_unavailable({ name: data.other.displayName })}</p>
  {/if}
</main>
