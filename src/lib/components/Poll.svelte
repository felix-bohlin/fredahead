<!--
  A poll inside its post: radio options and "Rösta" until you've voted (a
  plain form, works without JavaScript), then the results with your choice
  marked: one bar an option, with the faces of the friends who picked it.
  "Vem röstade vad?" opens a sheet with everyone's names under their pick,
  and the old community polls' split ("Killar/Tjejer", here your friends vs
  the rest). Over: results for everyone.
-->
<script lang="ts">
  import {
    Avatar,
    Button,
    Drawer,
    DrawerContent,
    DrawerHeader,
    DrawerTitle,
    Fieldset,
    List,
    ListItem,
    Radio,
  } from "opui-css/svelte"
  import { enhance } from "$app/forms"
  import { afterNavigate } from "$app/navigation"
  import { swallowClickThrough } from "#lib/client/click-through.ts"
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

  const status = $derived(
    !poll.open
      ? m.poll_closed()
      : poll.endsAt
        ? m.poll_ends({ time: shortTime(poll.endsAt, now, getLocale()) })
        : m.poll_open(),
  )
  const detailsId = $derived(`poll-${postId}-details`)
  const hasDetails = $derived(poll.showResults && poll.total > 0)
  // The split only says something when both sides voted.
  const showSplit = $derived(poll.split.friends.total > 0 && poll.split.rest.total > 0)

  const nameOf = (voter: PollVoter) => (voter.status === "deleted" ? m.former_member() : voter.displayName)
  const friendsOf = (optionId: number) => (poll.voters[optionId] ?? []).filter((voter) => voter.friend)
  const names = (voters: PollVoter[]) =>
    new Intl.ListFormat(getLocale() === "sv" ? "sv-SE" : "en-GB", { type: "conjunction" }).format(voters.map(nameOf))

  // Following a name leaves the sheet behind, even when it's this same page.
  afterNavigate(() => {
    const sheet = document.getElementById(detailsId)
    if (sheet instanceof HTMLDialogElement) sheet.close()
  })
</script>

<div class="fh-poll">
  {#if poll.showResults}
    <!-- Short names: the question is the post right above (and up to 2000 characters). -->
    <ol class="fh-poll-results" id="poll-{postId}-results" tabindex="-1" aria-label={m.poll_results_short()}>
      {#each poll.options as option (option.id)}
        {@const friends = friendsOf(option.id)}
        <li data-leading={option.leading ? "" : undefined}>
          <div class="fh-poll-option">
            <span class="fh-poll-label">
              {option.label}
              {#if poll.mine === option.id}<span class="fh-poll-mine">✓ {m.poll_your_vote()}</span>{/if}
            </span>
            {#if friends.length}
              <div class="ui-avatar-group fh-poll-faces" aria-hidden="true">
                {#each friends.slice(0, FACES) as friend (friend.username)}
                  <UserAvatar name={nameOf(friend)} avatarKey={friend.status === "deleted" ? null : friend.avatarKey} size="x-small" />
                {/each}
                {#if friends.length > FACES}<Avatar size="x-small" variant="tonal">+{friends.length - FACES}</Avatar>{/if}
              </div>
            {/if}
            <span class="fh-poll-percent" aria-hidden="true">{option.percent} %</span>
          </div>
          <span class="fh-poll-bar" aria-hidden="true"><span style:inline-size="{option.percent}%"></span></span>
          <span class="ui-sr-only">
            {m.poll_option_result({ option: option.label, percent: option.percent, count: option.votes })}.
            {#if friends.length}{m.poll_friends_picked({ names: names(friends) })}{/if}
          </span>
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
      <Button type="button" size="small" variant="tonal" command="show-modal" commandfor={detailsId}>{m.poll_details()}</Button>
    {/if}
  </div>
</div>

{#if hasDetails}
  <Drawer id={detailsId} side="block-end" class="fh-poll-details" scrollLock oncancel={swallowClickThrough}>
    <DrawerHeader closeLabel={m.close()}>
      <DrawerTitle>{m.poll_details_title()}</DrawerTitle>
    </DrawerHeader>
    <DrawerContent>
      {#if showSplit}
        <p class="fh-poll-legend" aria-hidden="true">
          <span><span class="fh-poll-key fh-poll-friends"></span>{m.poll_split_friends({ count: poll.split.friends.total })}</span>
          <span><span class="fh-poll-key fh-poll-rest"></span>{m.poll_split_rest({ count: poll.split.rest.total })}</span>
        </p>
      {/if}
      {#each poll.options as option (option.id)}
        {@const voters = poll.voters[option.id] ?? []}
        {@const friends = poll.split.friends.percent[option.id] ?? 0}
        {@const rest = poll.split.rest.percent[option.id] ?? 0}
        <div class="fh-poll-voters">
          <h3 class="fh-poll-voters-heading">
            <span>
              {option.label}
              {#if poll.mine === option.id}<span class="fh-poll-mine">✓ {m.poll_your_vote()}</span>{/if}
            </span>
            <span class="fh-muted">{option.percent} % · {m.poll_votes({ count: option.votes })}</span>
          </h3>
          {#if showSplit}
            <!-- Two bars like the old community polls: your friends, then the rest. -->
            <span class="fh-poll-split" aria-hidden="true">
              <span class="fh-poll-friends"><span style:inline-size="{friends}%"></span><small>{friends} %</small></span>
              <span class="fh-poll-rest"><span style:inline-size="{rest}%"></span><small>{rest} %</small></span>
            </span>
            <p class="ui-sr-only">{m.poll_split_result({ friends, rest })}</p>
          {/if}
          {#if voters.length}
            <List variant="transparent" flush dense>
              {#each voters as voter (voter.username)}
                {#if voter.status === "deleted"}
                  <ListItem label={m.former_member()}>
                    {#snippet start()}<UserAvatar name={m.former_member()} size="x-small" />{/snippet}
                  </ListItem>
                {:else}
                  <ListItem href="/u/{voter.username}" label={voter.displayName}>
                    {#snippet start()}<UserAvatar name={voter.displayName} size="x-small" avatarKey={voter.avatarKey} />{/snippet}
                  </ListItem>
                {/if}
              {/each}
            </List>
          {:else}
            <p class="fh-muted">{m.poll_nobody()}</p>
          {/if}
        </div>
      {/each}
    </DrawerContent>
  </Drawer>
{/if}
