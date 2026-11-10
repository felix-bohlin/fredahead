<script lang="ts">
  import { Button, Fieldset, Radio } from "opui-css/svelte"
  import { untrack } from "svelte"
  import { enhance } from "$app/forms"
  import { withToast } from "#lib/client/toast.ts"
  import {
    THEME_FONTS,
    THEME_SWATCHES,
    type ThemeFont,
    themeScope,
    type ThemeScheme,
    type ThemeVibe,
  } from "#lib/domain/profile-theme.ts"
  import { m } from "#lib/paraglide/messages.js"

  let { data, form } = $props()

  // The form's current choices, for the live preview (with JavaScript).
  const start = untrack(() => data.theme)
  let swatch = $state<string>(THEME_SWATCHES.includes(start.source as never) ? start.source : "custom")
  let custom = $state(start.source)
  let scheme = $state<ThemeScheme>(start.scheme)
  let font = $state<ThemeFont>(start.font)
  let vibe = $state<ThemeVibe>(start.vibe)
  const preview = $derived(
    themeScope({ source: swatch === "custom" ? custom : swatch, scheme, font, vibe }),
  )

  // Named for screen readers (the circles are just colors).
  const swatchNames: Record<string, () => string> = {
    "#f0782b": m.color_orange,
    "#e5486f": m.color_pink,
    "#b04fd6": m.color_purple,
    "#4f6ef7": m.color_blue,
    "#1ba6b8": m.color_teal,
    "#2f9e44": m.color_green,
    "#e8b100": m.color_yellow,
    "#d63a2f": m.color_red,
  }

  const schemes: [ThemeScheme, () => string][] = [
    ["auto", m.theme_scheme_auto],
    ["light", m.theme_scheme_light],
    ["dark", m.theme_scheme_dark],
  ]
  const vibes: [ThemeVibe, () => string, () => string][] = [
    ["brutalist", m.theme_vibe_brutalist, m.theme_vibe_brutalist_hint],
    ["soft", m.theme_vibe_soft, m.theme_vibe_soft_hint],
    ["glossy", m.theme_vibe_glossy, m.theme_vibe_glossy_hint],
  ]
</script>

<svelte:head>
  <title>{m.theme_title()} · {m.site_name()}</title>
</svelte:head>

<main class="fh-main ui-layout-column">
  <hgroup>
    <h1>🎨 {m.theme_title()}</h1>
    <p class="fh-muted">{m.theme_intro()}</p>
  </hgroup>

  <form method="post" action="?/save" class="ui-form fh-theme-form" use:enhance={withToast(m.theme_saved, { reset: false })}>
    <Fieldset>
      <legend>{m.theme_color()}</legend>
      <div class="fh-swatches">
        {#each THEME_SWATCHES as color (color)}
          <label class="fh-swatch" style="--fh-swatch: {color}">
            <input type="radio" name="swatch" value={color} bind:group={swatch} />
            <span class="ui-sr-only">{swatchNames[color]?.() ?? color}</span>
          </label>
        {/each}
        <label class="fh-swatch fh-swatch-custom">
          <input type="radio" name="swatch" value="custom" bind:group={swatch} />
          <span>{m.theme_color_custom()}</span>
          <input
            type="color"
            name="custom"
            aria-label={m.theme_color_custom()}
            bind:value={custom}
            oninput={() => (swatch = "custom")}
          />
        </label>
      </div>
    </Fieldset>

    <Fieldset>
      <legend>{m.theme_scheme()}</legend>
      {#each schemes as [value, label] (value)}
        <Radio name="scheme" {value} label={label()} bind:group={scheme} />
      {/each}
    </Fieldset>

    <Fieldset>
      <legend>{m.theme_font()}</legend>
      {#each Object.entries(THEME_FONTS) as [value, f] (value)}
        <Radio name="font" {value} bind:group={font}>
          <span style="font-family: {f.stack}">{f.label}</span>
        </Radio>
      {/each}
    </Fieldset>

    <Fieldset>
      <legend>{m.theme_vibe()}</legend>
      {#each vibes as [value, label, hint] (value)}
        <Radio name="vibe" {value} label={label()} endText={hint()} bind:group={vibe} />
      {/each}
    </Fieldset>

    {#if form?.problem === "theme"}<p class="ui-invalid-text" role="alert">{m.theme_problem()}</p>{/if}

    <section class={["fh-theme-preview", "fh-profile-theme", preview?.class]} style={preview?.style} aria-label={m.theme_preview()}>
      <h2>{m.theme_preview_title()}</h2>
      <p>{m.theme_preview_text()}</p>
      <Button variant="filled" color="primary" type="button">{m.theme_preview_button()}</Button>
    </section>

    <div class="ui-layout-row fh-composer-actions">
      <Button href="/u/{data.username}" variant="outlined">{m.theme_view_profile()}</Button>
      <Button type="submit" variant="filled" color="primary">{m.theme_save()}</Button>
    </div>
  </form>

  {#if data.customized}
    <form method="post" action="?/reset" use:enhance={withToast(m.theme_reset_done, { confirm: m.theme_reset_confirm })}>
      <Button type="submit" variant="transparent" size="small">{m.theme_reset()}</Button>
    </form>
  {/if}
</main>
