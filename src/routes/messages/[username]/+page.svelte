<script lang="ts">
  import { Button, Message, Messages, Textarea } from "opui-css/svelte"
  import { onMount } from "svelte"
  import { enhance } from "$app/forms"
  import { invalidate } from "$app/navigation"
  import { pulse } from "#lib/client/pulse.svelte.ts"
  import { withToast } from "#lib/client/toast.ts"
  import ReactionBar from "#lib/components/ReactionBar.svelte"
  import RichText from "#lib/components/RichText.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { MESSAGE_MAX, THREAD_POLL_MS } from "#lib/domain/messages.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data, form } = $props()

  // Today: just the time. Older: day, month and time.
  const time = (at: number) => {
    const sameDay = new Date(at).toDateString() === new Date(data.now).toDateString()
    return new Intl.DateTimeFormat(getLocale() === "sv" ? "sv-SE" : "en-GB", {
      ...(sameDay ? {} : { day: "numeric", month: "short" }),
      hour: "2-digit",
      minute: "2-digit",
    }).format(at)
  }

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

  let list = $state<HTMLElement>()
  // Keep the newest message in view as messages arrive.
  $effect(() => {
    void data.messages.length
    list?.lastElementChild?.scrollIntoView({ block: "end" })
  })
</script>

<svelte:head>
  <title>{m.thread_title({ name: data.other.displayName })} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column fh-thread">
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
      <div class="fh-thread-list" bind:this={list}>
        {#each data.messages as message, i (message.id)}
          {@const newAuthor = i === 0 || data.messages[i - 1].senderId !== message.senderId}
          <Message
            outgoing={message.fromMe}
            {newAuthor}
            author={message.fromMe ? undefined : data.other.displayName}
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
                    <Button type="submit" size="x-small" variant="transparent">{m.delete()}</Button>
                  </form>
                {/if}
                {#if message.id === data.seenId}<span class="fh-muted fh-seen">{m.thread_seen()} ✓</span>{/if}
              </div>
            {/snippet}
          </Message>
        {/each}
      </div>
    </Messages>
  {:else}
    <p class="fh-muted">{m.thread_empty()}</p>
  {/if}

  {#if data.other.canReceive}
    <form method="post" action="?/send" class="ui-form fh-composer fh-comment-form" use:enhance>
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
        error={form?.problem === "too_long"}
        endText={form?.problem === "too_long" ? m.thread_problem_too_long() : undefined}
      />
      <Button type="submit" variant="filled" color="primary">{m.thread_send()}</Button>
    </form>
  {:else}
    <p class="fh-muted">{m.thread_unavailable({ name: data.other.displayName })}</p>
  {/if}
</main>
