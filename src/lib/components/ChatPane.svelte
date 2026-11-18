<!--
  One open conversation in the chat view: a head (who, and a button for the
  details drawer), the messages scrolling in between, and the reply box
  pinned at the bottom. Opens at the "new messages" line if there is one (or
  at #s-123 from a notification), else at the newest. Follows new messages
  and "typing…" while you're at the bottom; scrolled up to read, it stays
  put and offers a "N new messages ↓" button instead (unless it's your own).
-->
<script lang="ts">
  import { Button, Message, MessageList } from "opui-css/svelte"
  import { type Snippet, tick, untrack } from "svelte"
  import Icon from "#lib/components/Icon.svelte"
  import { m } from "#lib/paraglide/messages.js"

  let {
    newest,
    typing = null,
    direct = false,
    older = null,
    info,
    infoLabel,
    head,
    children,
    composer,
  }: {
    /** The newest message shown, to follow as messages arrive. */
    newest: { id: number; fromMe: boolean } | null
    /** "Anna skriver…", or null. */
    typing?: string | null
    /** A 1:1 chat, whose lists take OPUI's `direct` (no names or avatars). */
    direct?: boolean
    /** A link to the page of older messages, if there is one. */
    older?: string | null
    /** The id of the details drawer the head's info button opens. */
    info: string
    infoLabel: string
    head: Snippet
    children: Snippet
    composer?: Snippet
  } = $props()

  let scroller = $state<HTMLElement>()
  let atBottom = true
  let first = true
  let newestSeen = 0
  /** The newest message when you were last at the bottom. */
  let mark = 0
  /** Messages from others that arrived below while you were scrolled up. */
  let unseen = $state(0)

  function onscroll() {
    if (!scroller) return
    atBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 96
    if (atBottom) {
      unseen = 0
      mark = newestSeen
    }
  }

  const toBottom = () => scroller?.scrollTo({ top: scroller.scrollHeight })

  function jump() {
    scroller?.scrollTo({ top: scroller.scrollHeight, behavior: "smooth" })
    unseen = 0
    mark = newestSeen
  }

  /** Incoming bubbles newer than `mark`. */
  function countUnseen() {
    if (!scroller) return 0
    return [...scroller.querySelectorAll<HTMLElement>('.ui-message:not(.ui-outgoing)[id^="s-"]')].filter(
      (bubble) => Number(bubble.id.slice(2)) > mark,
    ).length
  }

  $effect(() => {
    const id = newest?.id ?? 0
    const mine = newest?.fromMe ?? false
    untrack(() => {
      if (!scroller) return
      if (first) {
        first = false
        const hash = decodeURIComponent(location.hash.slice(1))
        const target = (hash ? document.getElementById(hash) : null) ?? scroller.querySelector<HTMLElement>(".fh-new-divider")
        if (target && scroller.contains(target)) target.scrollIntoView({ block: hash ? "center" : "start" })
        else toBottom()
        onscroll()
        mark = id
      } else if (id > newestSeen) {
        if (atBottom || mine) {
          toBottom()
          mark = id
          unseen = 0
        } else unseen = countUnseen()
      }
      newestSeen = id
    })
  })

  // "Typing…" appearing at the bottom: keep it in view if you're there.
  $effect(() => {
    if (!typing) return
    untrack(async () => {
      if (!atBottom) return
      await tick()
      toBottom()
    })
  })
</script>

<div class="fh-chat-thread">
  <header class="fh-chat-head">
    <Button class="fh-chat-back" href="/messages" size="small" variant="transparent" aria-label={m.chat_back()}>
      <Icon name="back" />
    </Button>
    {@render head()}
    <Button type="button" size="small" variant="transparent" command="show-modal" commandfor={info} aria-label={infoLabel} title={infoLabel}>
      <Icon name="info" />
    </Button>
  </header>

  <div class="fh-chat-scroll" bind:this={scroller} {onscroll}>
    {#if older}
      <div class="fh-chat-older">
        <Button href={older} size="small" variant="outlined">{m.thread_older()}</Button>
      </div>
    {/if}
    {@render children()}
    <!-- OPUI's typing bubble is the picture; the words are the line below it,
         which is always present so screen readers hear it when someone starts. -->
    {#if typing}
      <MessageList {direct} class="fh-typing" aria-hidden="true"><Message typing /></MessageList>
    {/if}
    <p class="fh-typing-who" role="status">{typing ?? ""}</p>
    {#if unseen}
      <div class="fh-chat-jump">
        <Button type="button" size="small" variant="filled" color="primary" onclick={jump}>{m.chat_jump_new({ count: unseen })}</Button>
      </div>
    {/if}
  </div>

  {#if composer}
    <div class="fh-chat-compose">
      {@render composer()}
    </div>
  {/if}
</div>
