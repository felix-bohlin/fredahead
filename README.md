# Fredahead

A tiny, invite-only, nostalgic social network for a group of friends, built
as a birthday present. Also a real-world stress test of
[Open Props UI v6](https://github.com/felix-bohlin/ui).

- **Stack:** SvelteKit 3 (Svelte 5) on Cloudflare Workers + D1 + R2, built
  with [Vite+](https://viteplus.dev) (Vite, Vitest, Oxlint, Oxfmt).
- **UI:** `opui-css` 6.0.0-rc.2 only. Gaps and bugs are logged in
  [`docs/opui-log.md`](docs/opui-log.md), indexed for the library in
  [felix-bohlin/ui#443](https://github.com/felix-bohlin/ui/issues/443).
- **i18n:** Swedish + English via Paraglide.
- **Plan and schedule:** [`docs/plan.md`](docs/plan.md).

## Requirements

- Node 26.10+, see `.node-version`. It's our choice to match OPUI's `engines`, not a hard need: on an older Node pnpm only warns, and the build and the tests pass on Node 22.
- pnpm 12 (`packageManager` in `package.json`). Its settings, including which dependencies may run build scripts, are in `pnpm-workspace.yaml`.

## Commands

| Command                                            | What it does                                                                          |
| -------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `pnpm dev`                                         | Vite dev server with local D1/R2 via Wrangler's proxy                                 |
| `pnpm check`                                       | `svelte-check` + `vp check` (format, lint)                                            |
| `pnpm fix`                                         | Format and auto-fix lint issues                                                       |
| `pnpm test`                                        | All tests: unit + integration (real D1 via Miniflare)                                 |
| `pnpm test:unit`                                   | Pure domain logic only (fast)                                                         |
| `pnpm test:integration`                            | Schema, triggers, sessions against an in-memory D1                                    |
| `pnpm build`                                       | Production build for Cloudflare Workers                                               |
| `pnpm preview`                                     | Build, then run the real Worker locally on `:8787`                                    |
| `pnpm db:generate`                                 | Generate a migration from `src/lib/server/db/schema.ts`                               |
| `pnpm db:migrate:local`                            | Apply migrations to the local D1                                                      |
| `pnpm test:e2e`                                    | Build, then Playwright against the real Worker (passkeys via a virtual authenticator) |
| `pnpm admin:link --username <u> [--name "<Name>"]` | One-time login link on the local D1 (creates an admin if new)                         |

## Environments

| Where       | URL                                            | Data                                                                         |
| ----------- | ---------------------------------------------- | ---------------------------------------------------------------------------- |
| Production  | The custom domain                              | D1 `fredahead-eu` (Western Europe), R2 `fredahead-media-eu` (Western Europe) |
| PR previews | `pr-<n>` on the custom domain                  | D1 `fredahead-preview`, R2 `fredahead-media-preview`                         |
| Local       | `pnpm dev` (`:5173`), `pnpm preview` (`:8787`) | Local D1/R2 in `.wrangler/` (wrangler env `dev`)                             |

- Pushes to `main` deploy production (`.github/workflows/deploy.yml`) once CI
  passes on them. Pull requests get a Worker Preview (`preview.yml`) and a
  comment when it's up, without its URL (PRs are public).
- Production's workers.dev URL redirects to the custom domain.
- Both workflows need the GitHub secrets `CLOUDFLARE_API_TOKEN` (Workers, R2
  and D1 edit) and `CLOUDFLARE_ACCOUNT_ID`. D1 and R2 are created by name on
  the first run; D1 ids are looked up and pinned in CI, never committed.

## Logging in

- **Production / previews:** GitHub → Actions → **Admin login link** → Run
  workflow (target, username, display name for a new account). The one-time
  link (24 h) is in the run summary. Open it on your phone, enter the
  passphrase from the `ADMIN_LINK_PASSPHRASE` secret, then "Spara en passkey
  på den här enheten".
- **Locally:** `pnpm dev`, then `pnpm admin:link --username you --name "You"`
  and open the printed link. `node scripts/dev-invite.ts --from you` makes an
  invite link for trying sign-up.

## Notes

- Imports use SvelteKit 3's `#lib/...` subpath imports with explicit file
  extensions (`#lib/domain/redirects.ts`); `$lib` no longer exists.
- Cloudflare bindings (D1, R2, vars) come from
  `import { env } from "cloudflare:workers"`; adapter-cloudflare 8 no longer
  passes `platform`. Types live in `src/app.d.ts` (`Cloudflare.Env`).
- `/dev/*` routes are developer-only and 404 when `ENVIRONMENT` is
  `production`. `pnpm dev` and `pnpm preview` run with `ENVIRONMENT=development`.
- **Data rules live in the database.** Counters (`user_stats`, reaction and
  comment counts) are kept by triggers in `drizzle/0002_triggers.sql`, and
  everything reactable or commentable has a row in `subjects`, so deletes
  cascade. Multi-step writes go in one `db.batch()` with `assertInBatch()`
  (`src/lib/server/db/guard.ts`) for preconditions.
- **Auth is enforced in `hooks.server.ts`**: every path is members-only
  unless listed in `src/lib/domain/access.ts`.
- Paraglide's message-format plugin is loaded from `node_modules` (see
  `project.inlang/settings.json`) so builds don't depend on a CDN.
