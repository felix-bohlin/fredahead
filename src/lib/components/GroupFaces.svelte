<!--
  A group chat's avatar: two of its members' faces, overlapping (OPUI's
  avatar group, by its class: the group's name is right next to it, so the
  faces are decoration). With nobody else left, the group's initials.
-->
<script lang="ts">
  import UserAvatar from "#lib/components/UserAvatar.svelte"

  let {
    name,
    faces,
  }: {
    name: string
    faces: { displayName: string; avatarKey: string | null }[]
  } = $props()
</script>

{#if faces.length}
  <span class="ui-avatar-group fh-group-faces" aria-hidden="true">
    {#each faces.slice(0, 2) as face, i (i)}
      <UserAvatar name={face.displayName} size="x-small" avatarKey={face.avatarKey} />
    {/each}
  </span>
{:else}
  <UserAvatar {name} size="small" />
{/if}
