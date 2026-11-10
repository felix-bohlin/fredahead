<script lang="ts">
  import {
    Button,
    Callout,
    CalloutContent,
    Card,
    CardActions,
    CardContent,
    CardHeader,
    DescriptionList,
    DescriptionListDescription,
    DescriptionListItem,
    DescriptionListTerm,
  } from "opui-css/svelte"
  import { formatDate } from "#lib/format.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { data, form } = $props()
</script>

<svelte:head>
  <title>{m.approve_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-page">
  <Card as="section" variant="outlined" density="spacious" class="fh-hero">
    <CardHeader><h1>{m.approve_title()}</h1></CardHeader>
    {#if form?.outcome}
      <CardContent>
        <Callout severity={form.outcome === "approved" ? "success" : "warning"}>
          <CalloutContent>
            <p role="status">
              {form.outcome === "approved"
                ? m.approve_done()
                : form.outcome === "denied"
                  ? m.approve_denied()
                  : m.approve_gone()}
            </p>
          </CalloutContent>
        </Callout>
      </CardContent>
    {:else if data.link}
      <CardContent>
        <p><strong>{m.approve_question({ name: data.me })}</strong></p>
        <DescriptionList>
          <DescriptionListItem>
            <DescriptionListTerm>{m.approve_code()}</DescriptionListTerm>
            <DescriptionListDescription><span class="fh-code">{data.link.code}</span></DescriptionListDescription>
          </DescriptionListItem>
          <DescriptionListItem>
            <DescriptionListTerm>{m.approve_device()}</DescriptionListTerm>
            <DescriptionListDescription>{data.link.device ?? m.unknown()}</DescriptionListDescription>
          </DescriptionListItem>
          <DescriptionListItem>
            <DescriptionListTerm>{m.approve_where()}</DescriptionListTerm>
            <DescriptionListDescription>{data.link.where ?? m.unknown()}</DescriptionListDescription>
          </DescriptionListItem>
          <DescriptionListItem>
            <DescriptionListTerm>{m.approve_when()}</DescriptionListTerm>
            <DescriptionListDescription>{formatDate(data.link.createdAt, getLocale())}</DescriptionListDescription>
          </DescriptionListItem>
        </DescriptionList>
        <Callout severity="warning"><CalloutContent><p>{m.approve_warning()}</p></CalloutContent></Callout>
      </CardContent>
      <CardActions>
        <form method="post" action="?/deny">
          <Button type="submit" variant="outlined">{m.approve_no()}</Button>
        </form>
        <form method="post" action="?/approve">
          <Button type="submit" variant="filled" color="primary">{m.approve_yes()}</Button>
        </form>
      </CardActions>
    {:else}
      <CardContent>
        <Callout severity="warning"><CalloutContent><p>{m.approve_unknown()}</p></CalloutContent></Callout>
        <Button href="/approve" variant="outlined">{m.approve_continue()}</Button>
      </CardContent>
    {/if}
  </Card>
</main>
