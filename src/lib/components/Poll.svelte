<!--
  A poll inside its post: radio options and "Rösta" until you've voted (a
  plain form, works without JavaScript), then the results with your choice
  marked: one bar an option, with the faces of the friends who picked it.
  "Vem röstade vad?" unfolds the results in place: everyone's names under
  their pick, and the old community polls' split ("Killar/Tjejer", here your
  friends vs the rest). Over: results for everyone.
-->
<script lang="ts">
  import { Avatar, Button, Fieldset, Radio } from "opui-css/svelte"
  import { SvelteSet } from "svelte/reactivity"
  import { enhance } from "$app/forms"
  import { withToast } from "#lib/client/toast.ts"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { shortTime } from "#lib/domain/time.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"
  import type { PollView, PollVoter } from "#lib/server/services/polls.ts"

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

  /** Friends' faces on a result before the rest are counted ("+2"). */
  const FACES = 3
  /** Names an option shows unfolded before "+5 till". */
  const PEOPLE = 8

  const status = $derived(
    !poll.open
      ? m.poll_closed()
      : poll.endsAt
        ? m.poll_ends({ time: shortTime(poll.endsAt, now, getLocale()) })
        : m.poll_open(),
  )
  const resultsId = $derived(`poll-${postId}-results`)
  const hasDetails = $derived(poll.showResults && poll.total > 0)
  // The split only says something when both sides voted.
  const showSplit = $derived(poll.split.friends.total > 0 && poll.split.rest.total > 0)

  const nameOf = (voter: PollVoter) => (voter.status === "deleted" ? m.former_member() : voter.displayName)
  const friendsOf = (optionId: number) => (poll.voters[optionId] ?? []).filter((voter) => voter.friend)
  const names = (voters: PollVoter[]) =>
    new Intl.ListFormat(getLocale() === "sv" ? "sv-SE" : "en-GB", { type: "conjunction" }).format(voters.map(nameOf))

  /** "Vem röstade vad?" unfolded, and the options showing all their names. */
  let unfolded = $state(false)
  const everyone = new SvelteSet<number>()
</script>

<div class="fh-poll" data-unfolded={unfolded ? "" : undefined}>
  {#if poll.showResults}
    {#if unfolded && showSplit}
      <p class="fh-poll-legend" aria-hidden="true">
        <span><span class="fh-poll-key fh-poll-friends"></span>{m.poll_split_friends({ count: poll.split.friends.total })}</span>
        <span><span class="fh-poll-key fh-poll-rest"></span>{m.poll_split_rest({ count: poll.split.rest.total })}</span>
      </p>
    {/if}
    <!-- Short names: the question is the post right above (and up to 2000 characters). -->
    <ol class="fh-poll-results" id={resultsId} tabindex="-1" aria-label={m.poll_results_short()}>
      {#each poll.options as option (option.id)}
        {@const friends = friendsOf(option.id)}
        {@const voters = poll.voters[option.id] ?? []}
        <li data-leading={option.leading ? "" : undefined}>
          <!-- The row is the bar: a Meter under the option, its name. -->
          <div class="fh-poll-row">
          <meter
            class="ui-meter"
            min="0"
            max="100"
            value={option.percent}
            style:--_value={option.percent / 100}
            aria-labelledby="{resultsId}-o{option.id}"
            aria-valuetext={m.poll_option_value({ percent: option.percent, count: option.votes })}
          ></meter>
          <div class="fh-poll-option">
            <span class="fh-poll-label" id="{resultsId}-o{option.id}">
              {option.label}
              {#if poll.mine === option.id}<span class="fh-poll-mine">✓ {m.poll_your_vote()}</span>{/if}
            </span>
            {#if friends.length && !unfolded}
              <div class="ui-avatar-group fh-poll-faces" aria-hidden="true">
                {#each friends.slice(0, FACES) as friend (friend.username)}
                  <UserAvatar name={nameOf(friend)} avatarKey={friend.status === "deleted" ? null : friend.avatarKey} size="x-small" />
                {/each}
                {#if friends.length > FACES}<Avatar size="x-small" variant="tonal">+{friends.length - FACES}</Avatar>{/if}
              </div>
            {/if}
            <span class="fh-poll-percent" aria-hidden="true">{option.percent} %</span>
          </div>
          </div>
          {#if friends.length && !unfolded}
            <span class="ui-sr-only">{m.poll_friends_picked({ names: names(friends) })}</span>
          {/if}
          {#if unfolded}
            {@const friendsPercent = poll.split.friends.percent[option.id] ?? 0}
            {@const restPercent = poll.split.rest.percent[option.id] ?? 0}
            {#if showSplit}
              <!-- Two bars like the old community polls: your friends, then the rest. -->
              <span class="fh-poll-split" aria-hidden="true">
                <span class="fh-poll-friends"><span style:inline-size="{friendsPercent}%"></span><small>{friendsPercent} %</small></span>
                <span class="fh-poll-rest"><span style:inline-size="{restPercent}%"></span><small>{restPercent} %</small></span>
              </span>
              <span class="ui-sr-only">{m.poll_split_result({ friends: friendsPercent, rest: restPercent })}</span>
            {/if}
            {#if voters.length}
              {@const shown = everyone.has(option.id) ? voters : voters.slice(0, PEOPLE)}
              <ul class="fh-poll-people" aria-label={m.poll_voters({ option: option.label })}>
                {#each shown as voter (voter.username)}
                  <li>
                    {#if voter.status === "deleted"}
                      <span class="fh-poll-person"><UserAvatar name={m.former_member()} size="x-small" />{m.former_member()}</span>
                    {:else}
                      <a class="fh-poll-person" href="/u/{voter.username}"><UserAvatar name={voter.displayName} size="x-small" avatarKey={voter.avatarKey} />{voter.displayName}</a>
                    {/if}
                  </li>
                {/each}
                {#if shown.length < voters.length}
                  <li>
                    <Button type="button" size="small" variant="transparent" onclick={() => everyone.add(option.id)}>{m.poll_more_voters({ count: voters.length - shown.length })}</Button>
                  </li>
                {/if}
              </ul>
            {:else}
              <p class="fh-muted fh-poll-nobody">{m.poll_nobody()}</p>
            {/if}
          {/if}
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
      <div class="fh-poll-vote">
        <Button type="submit" size="small" variant="filled" color="primary">{m.poll_vote()}</Button>
        <span class="fh-muted">{m.poll_not_secret()}</span>
      </div>
    </form>
  {/if}
  <div class="fh-poll-footer">
    <p class="fh-muted">{m.poll_votes({ count: poll.total })} · {status}</p>
    {#if hasDetails}
      <!-- Needs a script to unfold; without one it isn't there. -->
      <Button type="button" size="small" variant="tonal" class="fh-js-only" aria-expanded={unfolded} aria-controls={resultsId} onclick={() => (unfolded = !unfolded)}>
        {m.poll_details()} <span class="fh-poll-chevron" aria-hidden="true">▾</span>
      </Button>
    {/if}
  </div>
</div>
