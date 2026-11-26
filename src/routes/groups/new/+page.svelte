<!--
  A new group chat: a name and at least two people. A plain form; with
  JavaScript, a search field narrows the list (ticked people stay ticked).
-->
<script lang="ts">
  import PersonPick from "#lib/components/PersonPick.svelte"
  import { Button, Field, FieldDescription, FieldLegend, Fieldset } from "opui-css/svelte"
  import { GROUP_MAX_MEMBERS, GROUP_NAME_MAX } from "#lib/domain/groups.ts"
  import { describedBy } from "#lib/field.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { data, form } = $props()

  const problems: Record<string, () => string> = {
    bad_name: m.group_problem_name,
    too_few: m.group_problem_too_few,
    too_many: () => m.group_problem_too_many({ max: GROUP_MAX_MEMBERS }),
    not_allowed: m.group_problem_not_allowed,
  }
  let filter = $state("")
  const matches = (name: string) => !filter.trim() || name.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase())
  const whoProblem = $derived(Boolean(form?.problem && form.problem !== "bad_name"))
  const shown = $derived(data.people.filter((person) => matches(person.displayName)).length)
  const ticked = (id: number, preset: boolean) => (form?.memberIds ? form.memberIds.includes(id) : preset)
</script>

<svelte:head>
  <title>{m.group_new_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <p><a href="/messages">← {m.messages_title()}</a></p>
  <h1>{m.group_new_title()}</h1>
  <p>{m.group_new_lead()}</p>

  <form method="post" class="ui-form">
    <Field for="group-name" label={m.group_name()} endText={form?.problem === "bad_name" ? m.group_problem_name() : undefined}>
      <input
        id="group-name"
        name="name"
        maxlength={GROUP_NAME_MAX}
        required
        defaultValue={form?.name ?? ""}
        aria-invalid={form?.problem === "bad_name" ? "true" : undefined}
        aria-describedby={describedBy("group-name", { "end-text": form?.problem === "bad_name" })}
      />
    </Field>
    <Fieldset aria-describedby="group-who-hint">
      <FieldLegend>{m.group_who()}</FieldLegend>
      <!-- After a failed submit (a full page load), focus lands here and reads the problem. -->
      <FieldDescription id="group-who-hint" tabindex={whoProblem ? -1 : undefined} autofocus={whoProblem || undefined}>
        {whoProblem ? problems[form!.problem!]?.() : m.group_who_hint()}
      </FieldDescription>
      <Field for="group-search" label={m.group_search()}>
        <input id="group-search" type="search" bind:value={filter} autocomplete="off" />
      </Field>
      <p class="ui-sr-only" role="status">{filter.trim() ? m.group_search_count({ count: shown }) : ""}</p>
      <ul class="fh-pick-list">
        {#each data.people as person (person.id)}
          <li hidden={!matches(person.displayName)}>
            <PersonPick {person} checked={ticked(person.id, person.preset)} />
          </li>
        {/each}
      </ul>
    </Fieldset>
    <Button type="submit" variant="filled" color="primary">{m.group_create()}</Button>
  </form>
</main>
