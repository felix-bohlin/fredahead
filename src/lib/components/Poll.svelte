<!--
  A poll inside its post: radio options and "Rösta" until you've voted (a
  plain form, works without JavaScript), then the results as OPUI Progress
  bars with your choice marked. Over: results for everyone.
-->
<script lang="ts">
  import { Button, Fieldset, Progress, Radio } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { withToast } from "#lib/client/toast.ts"
  import { shortTime } from "#lib/domain/time.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"
  import type { PollView } from "#lib/server/services/polls.ts"

  let {
    postId,
    poll,
    now,
    back,
  }: {
    postId: number
    /** The post's text (kept for callers; the poll names itself briefly). */
    question?: string
    poll: PollView
    now: number
    /** Where the form returns to without JavaScript. */
    back: string
  } = $props()

  const status = $derived(
    !poll.open
      ? m.poll_closed()
      : poll.endsAt
        ? m.poll_ends({ time: shortTime(poll.endsAt, now, getLocale()) })
        : m.poll_open(),
  )
</script>

<div class="fh-poll">
  {#if poll.showResults}
    <!-- Short names: the question is the post right above (and up to 2000 characters). -->
    <ol class="fh-poll-results" id="poll-{postId}-results" tabindex="-1" aria-label={m.poll_results_short()}>
      {#each poll.options as option (option.id)}
        <li data-leading={option.leading ? "" : undefined}>
          <span class="fh-poll-option">
            <span>
              {option.label}
              {#if poll.mine === option.id}<span class="fh-poll-mine">✓ {m.poll_your_vote()}</span>{/if}
            </span>
            <span class="fh-muted" aria-hidden="true">{option.percent} %</span>
          </span>
          <Progress
            value={option.percent}
            max={100}
            aria-label={m.poll_option_result({ option: option.label, percent: option.percent, count: option.votes })}
          />
        </li>
      {/each}
    </ol>
  {:else}
    <form method="post" action="/s/{postId}?/vote" class="fh-poll-form" use:enhance={withToast(m.poll_voted, { focus: () => document.getElementById(`poll-${postId}-results`) })}>
      <Fieldset>
        <legend class="ui-sr-only">{m.poll_choose_short()}</legend>
        {#each poll.options as option (option.id)}
          <Radio name="option" value={String(option.id)} label={option.label} required />
        {/each}
      </Fieldset>
      <input type="hidden" name="back" value={back} />
      <Button type="submit" size="small" variant="filled" color="primary">{m.poll_vote()}</Button>
    </form>
  {/if}
  <p class="fh-muted">{m.poll_votes({ count: poll.total })} · {status}</p>
</div>
