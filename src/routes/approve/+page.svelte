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
          for="approve-code"
          label={m.approve_code()}
          grouped
          endText={form?.problem === "unknown" ? m.approve_unknown() : undefined}
        >
          <input
            id="approve-code"
            name="code"
            maxlength={6}
            pattern={"[A-Za-z0-9]{6}"}
            autocapitalize="characters"
            spellcheck="false"
            autocomplete="off"
            required
            aria-invalid={form?.problem === "unknown" ? "true" : undefined}
            aria-describedby={form?.problem === "unknown" ? "approve-code-end-text" : undefined}
          />
        </OneTimeCode>
        <Button type="submit" variant="filled" color="primary">{m.approve_continue()}</Button>
      </form>
    </CardContent>
  </Card>
</main>
