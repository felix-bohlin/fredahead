# Fredahead runbook

Short answers for running the site. Commands use the repo's wrangler
(`pnpm exec wrangler …`) with a Cloudflare API token in the environment.

## Deploys

- A merge to `main` runs `.github/workflows/deploy.yml`:
  1. check, test and build
  2. make sure D1 and R2 exist
  3. pin the D1 ids
  4. migrate D1
  5. deploy the app Worker and the cron Worker
  6. smoke test
- Every PR gets a preview at `pr-<n>.fredahead.party`, with its own D1 and R2. The preview job comments the link on the PR.

## Logging in as admin

- Production: run the **Admin login link** workflow (Actions tab), with target `production` and your username. The one-time link (valid 24 h) is in the run summary.
- Local: `pnpm admin:link --username you --name "Your Name"`.

## The birthday person

- `/admin/bp`:
  - Create the placeholder (name and username).
  - Upload the profile picture.
- The seeding banner shows on every page until the account is claimed.

## Slowing down polling (if requests run high)

The app polls `/api/pulse` every 30 s at most (it backs off when nothing changes). To slow everyone down without a deploy:

```bash
pnpm exec wrangler d1 execute fredahead --remote --command "INSERT OR REPLACE INTO app_settings (key, value) VALUES ('pulse_min_ms', '90000')"
```

Delete the row to go back to normal.

## Backups and restores

- **D1 Time Travel** (built in, the last 7 days on the free plan) is the first choice for undoing a mistake:

  ```bash
  pnpm exec wrangler d1 time-travel info fredahead
  ```

  ```bash
  pnpm exec wrangler d1 time-travel restore fredahead --timestamp=2026-12-03T12:00:00Z
  ```

- **Weekly logical backups:**
  - The cron Worker (`workers/cron`) writes every table as JSON to the R2 bucket `fredahead-backups`, at `d1/<date>.json`, on Monday nights (03:17 UTC). Each file looks like `{ version, createdAt, tables: { <table>: [rows] } }`.
  - Backups older than 90 days are deleted automatically.
  - To fetch one:

    ```bash
    pnpm exec wrangler r2 object get fredahead-backups/d1/2026-11-23.json --remote --file backup.json
    ```

- **Media** (photos, avatars) live in `fredahead-media`, and deleted ones are removed nightly. Before a risky change, make a D1 Time Travel note:

  ```bash
  pnpm exec wrangler d1 time-travel info fredahead
  ```

## Nightly housekeeping (cron Worker)

At 03:17 UTC it:

- removes composer photos that were never posted (after 24 h)
- removes expired sessions and finished phone-login requests
- deletes R2 objects queued in `r2_trash`

Its logs are in Workers Observability, under `fredahead-cron`.
