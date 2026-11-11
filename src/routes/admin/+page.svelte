<script lang="ts">
  import { List, ListItem } from "opui-css/svelte"
  import { m } from "#lib/paraglide/messages.js"
</script>

<svelte:head>
  <title>{m.admin_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <h1>{m.admin_title()}</h1>
  <List bordered>
    <ListItem href="/admin/bp" label={m.admin_bp_title()} description={m.admin_bp_lead()} />
    <ListItem href="/admin/invites" label={m.admin_invites_title()} description={m.admin_invites_menu()} />
    <ListItem href="/admin/login-links" label={m.admin_links_title()} description={m.admin_links_lead()} />
  </List>
</main>
