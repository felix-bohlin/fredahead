<!--
  One open conversation in the chat view: a head (who, and a button for the
  details drawer), the messages scrolling in between, and the reply box
  pinned at the bottom. Opens at the newest message (or at #s-123 from a
  notification) and follows new ones while you're at the bottom; scrolled up
  to read, it stays put unless the new message is your own.
-->
<script lang="ts">
  import { Button } from "opui-css/svelte"
  import { type Snippet, untrack } from "svelte"
  import Icon from "#lib/components/Icon.svelte"
  import { m } from "#lib/paraglide/messages.js"

  let {
    newest,
    older = null,
    info,
    infoLabel,
    head,
    children,
    composer,
  }: {
    /** The newest message shown, to follow as messages arrive. */
    newest: { id: number; fromMe: boolean } | null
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

  function onscroll() {
    if (!scroller) return
    atBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 96
  }

  const toBottom = () => scroller?.scrollTo({ top: scroller.scrollHeight })

  $effect(() => {
    const id = newest?.id ?? 0
    const mine = newest?.fromMe ?? false
    untrack(() => {
      if (!scroller) return
      if (first) {
        first = false
        const hash = decodeURIComponent(location.hash.slice(1))
        const target = hash ? document.getElementById(hash) : null
        if (target && scroller.contains(target)) target.scrollIntoView({ block: "center" })
        else toBottom()
      } else if (id > newestSeen && (atBottom || mine)) toBottom()
      newestSeen = id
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
  </div>

  {#if composer}
    <div class="fh-chat-compose">
      {@render composer()}
    </div>
  {/if}
</div>
