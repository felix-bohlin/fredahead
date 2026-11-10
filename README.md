# Fredahead

A tiny, invite-only, nostalgic social network for a group of friends, built
as a birthday present. Also a real-world stress test of
[Open Props UI v6](https://github.com/felix-bohlin/ui).

- **Stack:** SvelteKit 3 (Svelte 5) on Cloudflare Workers + D1 + R2, built
  with [Vite+](https://viteplus.dev) (Vite, Vitest, Oxlint, Oxfmt).
- **UI:** `opui-css` 6.0.0-rc.2 only. Gaps and bugs are logged in
  [felix-bohlin/ui#443](https://github.com/felix-bohlin/ui/issues/443).
- **i18n:** Swedish + English via Paraglide.
- **Plan and schedule:** [`docs/plan.md`](docs/plan.md).

## Requirements

- Node 26.10+ (OPUI's `engines`), see `.node-version`.
- pnpm 10.

## Commands

| Command                 | What it does                                            |
| ----------------------- | ------------------------------------------------------- |
| `pnpm dev`              | Vite dev server with local D1/R2 via Wrangler's proxy   |
| `pnpm check`            | `svelte-check` + `vp check` (format, lint)              |
| `pnpm fix`              | Format and auto-fix lint issues                         |
| `pnpm test`             | Unit tests (Vitest via Vite+)                           |
| `pnpm build`            | Production build for Cloudflare Workers                 |
| `pnpm preview`          | Build, then run the real Worker locally on `:8787`      |
| `pnpm db:generate`      | Generate a migration from `src/lib/server/db/schema.ts` |
| `pnpm db:migrate:local` | Apply migrations to the local D1                        |

## Notes

- Imports use SvelteKit 3's `#lib/...` subpath imports with explicit file
  extensions (`#lib/domain/redirects.ts`); `$lib` no longer exists.
- Cloudflare bindings (D1, R2, vars) come from
  `import { env } from "cloudflare:workers"`; adapter-cloudflare 8 no longer
  passes `platform`. Types live in `src/app.d.ts` (`Cloudflare.Env`).
- `/dev/*` routes are developer-only and 404 when `ENVIRONMENT` is
  `production`. `pnpm dev` and `pnpm preview` run with `ENVIRONMENT=development`.
- Paraglide's message-format plugin is loaded from `node_modules` (see
  `project.inlang/settings.json`) so builds don't depend on a CDN.
