<!--
  Your account: a copy of everything you made, and deleting the account.
  The copy is a JSON file (a plain link); with JavaScript, the page also
  fetches your photos and zips them together with it, in the browser.
-->
<script lang="ts">
  import { Button, Callout, CalloutContent, Card, CardContent, Checkbox, Field } from "opui-css/svelte"
  import { zip, type ZipEntry } from "#lib/client/zip.ts"
  import type { AccountExport } from "#lib/server/services/account.ts"
  import { describedBy } from "#lib/field.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { data, form } = $props()

  let busy = $state(false)
  let status = $state("")

  const extension = (type: string | null) => (type?.includes("jpeg") ? "jpg" : type?.includes("png") ? "png" : "webp")

  async function downloadAll(event: MouseEvent) {
    event.preventDefault()
    if (busy) return
    busy = true
    try {
      status = m.account_export_preparing()
      const response = await fetch("/settings/account/export.json")
      if (!response.ok) throw new Error(String(response.status))
      const text = await response.text()
      const exported = JSON.parse(text) as AccountExport
      const encoder = new TextEncoder()
      const entries: ZipEntry[] = [{ name: "fredahead.json", data: encoder.encode(text) }]
      const pictures = [
        ...(exported.profile.avatar ? [{ name: "avatar", url: exported.profile.avatar }] : []),
        ...exported.photos.map((photo) => ({ name: `photos/${photo.id}`, url: photo.url })),
      ]
      let done = 0
      for (const picture of pictures) {
        status = m.account_export_photo({ done: ++done, total: pictures.length })
        const file = await fetch(new URL(picture.url).pathname)
        if (!file.ok) continue
        entries.push({
          name: `${picture.name}.${extension(file.headers.get("content-type"))}`,
          data: new Uint8Array(await file.arrayBuffer()),
        })
      }
      const url = URL.createObjectURL(zip(entries))
      const link = document.createElement("a")
      link.href = url
      link.download = `fredahead-${exported.profile.username}-${exported.exportedAt.slice(0, 10)}.zip`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      status = m.account_export_done()
    } catch {
      status = m.account_export_failed()
    } finally {
      busy = false
    }
  }

  const problem = $derived(form?.problem ?? null)
</script>

<svelte:head>
  <title>{m.account_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <h1>{m.account_title()}</h1>

  <Card as="section" variant="outlined" aria-labelledby="export-title">
    <CardContent>
      <h2 id="export-title">{m.account_export_title()}</h2>
      <p>{m.account_export_lead()}</p>
      <div class="ui-layout-row">
        <Button href="/settings/account/export.json" variant="filled" color="primary" aria-busy={busy || undefined} onclick={downloadAll}>
          {m.account_export_button()}
        </Button>
        <a href="/settings/account/export.json" download>{m.account_export_json()}</a>
      </div>
      <p class="fh-muted" role="status">{status}</p>
    </CardContent>
  </Card>

  <Card as="section" variant="outlined" aria-labelledby="delete-title">
    <CardContent>
      <h2 id="delete-title">{m.account_delete_title()}</h2>
      <p>{m.account_delete_lead()}</p>
      {#if problem === "last_admin"}
        <Callout severity="warning"><CalloutContent><p>{m.account_delete_last_admin()}</p></CalloutContent></Callout>
      {/if}
      <form method="post" action="?/delete" class="ui-form">
        <Checkbox label={m.account_delete_erase()} name="erase" />
        <Field
          for="fh-delete-confirm"
          label={m.account_delete_confirm({ username: data.username })}
          endText={problem === "confirm" ? m.account_delete_confirm_wrong() : undefined}
        >
          <input
            id="fh-delete-confirm"
            name="confirm"
            autocomplete="off"
            autocapitalize="none"
            spellcheck="false"
            required
            aria-invalid={problem === "confirm" ? "true" : undefined}
            aria-describedby={describedBy("fh-delete-confirm", { "end-text": problem === "confirm" })}
          />
        </Field>
        <Button type="submit" variant="filled" color="critical">{m.account_delete_button()}</Button>
      </form>
    </CardContent>
  </Card>
</main>
