<!--
  Start a chat without leaving the chat view: pick a person (a link to the
  thread), or switch to a new group (a name and people to tick), all in one
  dialog. Opened by the inbox's "new" button, or from a private chat's info
  drawer with that person already ticked for a group (client/chat.svelte.ts).
  Without JavaScript the people are plain links and "new group" goes to
  /groups/new.
-->
<script lang="ts">
  import PersonPick from "#lib/components/PersonPick.svelte"
  import {
    Button,
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    Field,
    FieldDescription,
    FieldLegend,
    Fieldset,
    List,
    ListItem,
  } from "opui-css/svelte"
  import { tick } from "svelte"
  import { applyAction, enhance } from "$app/forms"
  import { onNavigate } from "$app/navigation"
  import { NEW_CHAT_ID, newChat } from "#lib/client/chat.svelte.ts"
  import { swallowClickThrough } from "#lib/client/click-through.ts"
  import { once } from "#lib/client/once.ts"
  import Icon from "#lib/components/Icon.svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"
  import { GROUP_MAX_MEMBERS, GROUP_NAME_MAX } from "#lib/domain/groups.ts"
  import { describedBy } from "#lib/field.ts"
  import { m } from "#lib/paraglide/messages.js"

  let {
    people,
  }: {
    people: { id: number; username: string; displayName: string; avatarKey: string | null }[]
  } = $props()

  const uid = $props.id()
  const searchId = `${uid}-search`
  const nameId = `${uid}-name`
  const pickSearchId = `${uid}-pick-search`

  const dialog = () => {
    const element = document.getElementById(NEW_CHAT_ID)
    return element instanceof HTMLDialogElement ? element : null
  }
  let filter = $state("")
  let problem = $state<string | null>(null)

  const matches = (name: string) =>
    !filter.trim() || name.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase())
  const shown = $derived(people.filter((person) => matches(person.displayName)).length)

  const problems: Record<string, () => string> = {
    bad_name: m.group_problem_name,
    too_few: m.group_problem_too_few,
    too_many: () => m.group_problem_too_many({ max: GROUP_MAX_MEMBERS }),
    not_allowed: m.group_problem_not_allowed,
  }
  const whoProblem = $derived(problem && problem !== "bad_name" ? problem : null)

  // Picking someone navigates behind the dialog: close it first, so the
  // thread isn't inert and SvelteKit can move focus there.
  onNavigate(() => {
    dialog()?.close()
  })

  function onclose() {
    filter = ""
    problem = null
    newChat.mode = "person"
  }

  async function switchTo(mode: "person" | "group", event?: MouseEvent) {
    event?.preventDefault()
    newChat.prepare(mode, mode === "group" ? newChat.preset : [])
    problem = null
    await tick()
    dialog()?.querySelector<HTMLElement>(mode === "group" ? "input[name=name]" : "input[type=search]")?.focus()
  }

  // The form posts to /groups/new; a failure there is shown here (SvelteKit
  // only applies another page's failure to that page), a redirect is followed.
  const create = once(() => async ({ result }) => {
    if (result.type === "failure") {
      problem = String(result.data?.problem ?? "not_allowed")
      await tick()
      dialog()?.querySelector<HTMLElement>(problem === "bad_name" ? "input[name=name]" : "#fh-new-group-who")?.focus()
    } else await applyAction(result)
  })
</script>

<Dialog
  id={NEW_CHAT_ID}
  class="fh-new-chat"
  closedby="any"
  oncancel={swallowClickThrough}
  {onclose}
>
  <DialogHeader closeButton closeLabel={m.close()}>
    <DialogTitle>{newChat.mode === "group" ? m.group_new_title() : m.messages_new()}</DialogTitle>
  </DialogHeader>

  {#if newChat.mode === "person"}
    <DialogContent>
      <div class="ui-layout-column">
        <Field for={searchId} label={m.group_search()} hideLabel>
          <input
            id={searchId}
            placeholder={m.group_search()}
            type="search"
            bind:value={filter}
            autocomplete="off"
          />
        </Field>
        <Button href="/groups/new" variant="tonal" onclick={(event: MouseEvent) => switchTo("group", event)}>
          <Icon name="people" /><span class="ui-text">{m.group_new_link()}</span>
        </Button>
        <p class="ui-sr-only" role="status">{filter.trim() ? m.group_search_count({ count: shown }) : ""}</p>
        <List variant="transparent" class="fh-new-chat-people">
          {#each people.filter((person) => matches(person.displayName)) as person (person.id)}
            <ListItem href="/messages/{person.username}" label={person.displayName}>
              {#snippet start()}
                <UserAvatar name={person.displayName} size="small" avatarKey={person.avatarKey} />
              {/snippet}
            </ListItem>
          {/each}
        </List>
        {#if !shown}<p class="fh-muted">{m.chat_no_people()}</p>{/if}
      </div>
    </DialogContent>
  {:else}
    {#key newChat.round}
      <DialogContent>
        <!-- Inside the content (OPUI's dialog parts stay its direct children);
             the footer's submit button points here with form=. -->
        <form id="fh-new-group" method="post" action="/groups/new" class="ui-form" use:enhance={create}>
          <p>{m.group_new_lead()}</p>
          <Field for={nameId} label={m.group_name()} endText={problem === "bad_name" ? m.group_problem_name() : undefined}>
            <input
              id={nameId}
              name="name"
              maxlength={GROUP_NAME_MAX}
              required
              aria-invalid={problem === "bad_name" ? "true" : undefined}
              aria-describedby={describedBy(nameId, { "end-text": problem === "bad_name" })}
            />
          </Field>
          <Fieldset aria-describedby="fh-new-group-who">
            <FieldLegend>{m.group_who()}</FieldLegend>
            <FieldDescription id="fh-new-group-who" tabindex={-1} class={whoProblem ? "fh-error" : undefined}>
              {whoProblem ? problems[whoProblem]?.() : m.group_who_hint()}
            </FieldDescription>
            <Field for={pickSearchId} label={m.group_search()}>
              <input id={pickSearchId} type="search" bind:value={filter} autocomplete="off" />
            </Field>
            <p class="ui-sr-only" role="status">{filter.trim() ? m.group_search_count({ count: shown }) : ""}</p>
            <ul class="fh-pick-list">
              {#each people as person (person.id)}
                <li hidden={!matches(person.displayName)}>
                  <PersonPick {person} checked={newChat.preset.includes(person.id)} />
                </li>
              {/each}
            </ul>
          </Fieldset>
        </form>
      </DialogContent>
      <DialogFooter>
        <Button type="button" variant="transparent" onclick={() => switchTo("person")}>
          <Icon name="back" /><span class="ui-text">{m.messages_peek_back()}</span>
        </Button>
        <Button type="submit" form="fh-new-group" variant="filled" color="primary">{m.group_create()}</Button>
      </DialogFooter>
    {/key}
  {/if}
</Dialog>
