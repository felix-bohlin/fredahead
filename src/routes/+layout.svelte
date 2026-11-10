<script lang="ts">
  import "../app.css"
  import { Button } from "opui-css/svelte"
  import { page } from "$app/state"
  import { m } from "#lib/paraglide/messages.js"

  let { children, data } = $props()

  const links = $derived([
    { href: "/", label: m.nav_home() },
    { href: "/settings/security", label: m.nav_security() },
    ...(data.user?.role === "admin" ? [{ href: "/admin/login-links", label: m.nav_admin() }] : []),
  ])
</script>

{#if data.user}
  <header class="fh-header">
    <a class="fh-brand" href="/">{m.site_name()}</a>
    <nav class="fh-nav" aria-label={m.site_name()}>
      {#each links as link (link.href)}
        <Button
          href={link.href}
          size="small"
          variant="transparent"
          aria-current={page.url.pathname === link.href ? "page" : undefined}
        >
          {link.label}
        </Button>
      {/each}
      <form method="post" action="/logout">
        <Button type="submit" size="small" variant="outlined">{m.log_out()}</Button>
      </form>
    </nav>
  </header>
{/if}

{@render children()}
