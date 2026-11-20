<script lang="ts">
  import { Button, Card, CardContent, CardHeader, OneTimeCode } from "opui-css/svelte"
  import { m } from "#lib/paraglide/messages.js"

  let { form } = $props()
</script>

<svelte:head>
  <title>{m.approve_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-page">
  <Card as="section" variant="outlined" density="spacious" class="fh-hero">
    <CardHeader>
      <h1>{m.approve_title()}</h1>
      <p>{m.approve_lead()}</p>
    </CardHeader>
    <CardContent>
      <form method="post" class="ui-form">
        <OneTimeCode
          label={m.approve_code()}
          name="code"
          alphanumeric
          grouped
          autocomplete="off"
          required
          error={form?.problem === "unknown"}
          endText={form?.problem === "unknown" ? m.approve_unknown() : undefined}
        />
        <Button type="submit" variant="filled" color="primary">{m.approve_continue()}</Button>
      </form>
    </CardContent>
  </Card>
</main>
