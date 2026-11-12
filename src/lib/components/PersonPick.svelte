<!--
  One person to tick in a list (a new group, adding people to one): their
  face and name, so a long list of names is quicker to scan on a phone.
  The face is decoration; the checkbox is named by the name.
-->
<script lang="ts">
  import { Checkbox } from "opui-css/svelte"
  import UserAvatar from "#lib/components/UserAvatar.svelte"

  let {
    person,
    checked = false,
  }: {
    person: { id: number; displayName: string; avatarKey: string | null }
    checked?: boolean
  } = $props()
</script>

<Checkbox name="member" value={String(person.id)} {checked}>
  <span class="fh-pick-person">
    <UserAvatar name={person.displayName} size="x-small" avatarKey={person.avatarKey} decorative />
    {person.displayName}
  </span>
</Checkbox>
