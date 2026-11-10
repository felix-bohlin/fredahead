<script lang="ts">
  import { Button, Card, CardActions, CardContent, CardHeader } from "opui-css/svelte"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale, locales } from "#lib/paraglide/runtime.js"
  import { page } from "$app/state"
</script>

<svelte:head>
  <title>{m.site_name()}</title>
</svelte:head>

<main class="fh-page">
  <Card as="section" variant="outlined" density="spacious" class="fh-hero">
    <CardHeader>
      <h1 class="fh-logo">{m.site_name()}</h1>
      <p>{m.tagline()}</p>
    </CardHeader>
    <CardContent>
      <p>{m.coming_soon()}</p>
    </CardContent>
    <CardActions>
      <Button variant="filled" color="primary" disabled>{m.log_in()}</Button>
      <form method="post" action="/language" class="ui-layout-row">
        <input type="hidden" name="back" value={page.url.pathname + page.url.search} />
        {#each locales as locale (locale)}
          <Button
            type="submit"
            name="locale"
            value={locale}
            variant={getLocale() === locale ? "tonal" : "outlined"}
            size="small"
            aria-pressed={getLocale() === locale}
          >
            {locale === "sv" ? m.language_sv() : m.language_en()}
          </Button>
        {/each}
      </form>
    </CardActions>
  </Card>
</main>
