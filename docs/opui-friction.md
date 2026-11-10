# Open Props UI friction log

Running notes from building Fredahead on `opui-css@6.0.0-rc.2`, for triage in
[felix-bohlin/ui](https://github.com/felix-bohlin/ui). Newest first within each
section. Severity: **blocker** (had to work around to ship), **annoying**
(cost time), **nit**.

Each entry: what happened, the workaround in Fredahead, and a suggestion.

## Setup and distribution

### rc.2 is not on npm, and `next` (rc.1) breaks SvelteKit builds — blocker

- `npm view opui-css dist-tags` → `latest: 5.4.3`, `next: 6.0.0-rc.1`.
- rc.1 loses every theme color in Vite 8 / SvelteKit builds (fixed in rc.2 per
  `docs/releases/6.0.0.md`), so `next` is unusable for SvelteKit today.
- Workaround: packed rc.2 from PR #400 (`acbe18a`) with `pnpm pack` and
  installed it as `file:vendor/opui-css-6.0.0-rc.2.tgz`.
- Suggestion: publish rc.2 to `next`.

### `engines.node >= 26.10` forces Node 26 on consumers — annoying

- A CSS + components package requiring the newest Node means every consumer
  (local dev, CI, Cloudflare/Vercel build images) must be on Node 26. The
  sandbox shipped Node 22 LTS.
- Workaround: installed Node 26.13 via nvm; `.node-version` + CI on 26.
- Suggestion: is 26.10 needed at install time for consumers, or only for the
  repo's own scripts (`bin/opui-css.mjs`)? Consider a lower `engines` floor
  for the published package, or document why.

### `build.cssTarget` requirement isn't in the Svelte getting-started page — annoying

- Without `build.cssTarget: ["chrome123","edge123","firefox120","safari17.5"]`
  Vite 8 lowers `light-dark()` and `.ui-dark` / `.ui-light` on part of a page
  stops working. It's in the package README, but not on the Svelte/SvelteKit
  getting-started page, and `tests/apps/sveltekit/vite.config.ts` doesn't set
  it either (so that app wouldn't catch a regression in scoped schemes).
- Workaround: set it in `vite.config.ts`; verified 73 `light-dark(` kept in
  the built CSS.
- Suggestion: add it to the SvelteKit/Nuxt/Vite quick starts and the
  SvelteKit test app.

### Carousel selectors print lightningcss warnings on every Vite build — nit

- Known (`TODO.md`), but it's the first thing a new consumer sees in their
  build output and it looks like an error.
- Suggestion: silence via a compat-layer tweak, or mention it in the quick
  start.

## Theming

### Bundled themes pin blue, so `--ui-palette-source` alone doesn't recolor — annoying

- `themes/brutalist.css` sets `--ui-primary-source` and hardcodes hue 260–276
  in `--ui-surface` and `--ui-surface-tonal` (and `--ui-gray-hue: 260`).
  Setting `--ui-palette-source` after it changes almost nothing; the page stays
  blue.
- This also breaks per-section theming: a `.ui-palette` scope with its own
  source color keeps the theme's blue surfaces.
- Workaround (`src/lib/styles/theme.css`): re-pin `--ui-primary-source:
  var(--ui-palette-source)` and derive surfaces with relative colors, e.g.
  `light-dark(oklch(from var(--ui-palette-source) 0.96 0.025 h), …)`.
- Suggestion: have the example themes derive their hue-bearing roles from
  `--ui-palette-source` so they stay re-colorable, or document which tokens a
  consumer must re-pin.

## Missing components (planned in issue #441)

Built in Fredahead under `src/lib/opui-next/`, with upstream PRs planned:
Skeleton, Empty state, Pagination / Load more, File upload, Combobox.
Also missing and built app-side: relative time (not planned upstream), icons,
Menu arrow-key navigation, horizontal Menu / Message actions slot / Reactions
(PR #422, not in 6.0).
