# Fredahead runbook

Short answers for running the site. Commands use the repo's wrangler
(`pnpm exec wrangler …`) with a Cloudflare API token in the environment.

## Deploys

- CI (`.github/workflows/ci.yml`) runs `check` first, then the e2e tests, which it skips when nothing but `docs/`, `.claude/` or top-level Markdown changed since the last push to `main` that CI passed (a cancelled or failed run's commits count toward the next push). The restore drill after the e2e tests runs when the schema, migrations, drill scripts, `wrangler.jsonc`, dependencies or CI itself change; the weekly backup drills production either way. CI can also be run by hand on `main` (Actions → CI → Run workflow), and a green run deploys like a push.
- A push to `main` runs `.github/workflows/deploy.yml` once CI passes on it, for the commit CI tested:
  1. build (CI has checked and tested it; a deploy run by hand from the Actions tab checks and tests first)
  2. make sure D1 and R2 exist
  3. pin the D1 ids
  4. migrate D1
  5. deploy the app Worker and the cron Worker
  6. smoke test
- Every PR gets a preview at `pr-<n>` on the custom domain, with its own D1 and R2. The preview job says on the PR when it's up, without the link (PRs are public).

## Logging in as admin

- Production: run the **Admin login link** workflow (Actions tab), with target `production` and your username. The one-time link (valid 24 h) is in the run summary. Opening it asks for the passphrase you saved as the repository secret `ADMIN_LINK_PASSPHRASE` (Settings → Secrets and variables → Actions), since anyone can read run summaries in a public repo; the workflow fails without the secret, and five wrong passphrases use the link up.
- Local: `pnpm admin:link --username you --name "Your Name"`.

## The birthday person and launch day

- `/admin/bp`:
  - Create the placeholder (name and username).
  - Upload the profile picture.
  - **Den stora dagen:** set launch day (the day they get the card) and their own birthday. Until a date is set, the secret banner says "snart". If launch day is their birthday, the splash says "Grattis på födelsedagen", otherwise "Grattis i efterskott".
  - Make the card (a one-time link with a QR code), print it, and hand it over on the day.
- The seeding banner shows on every page until the account is claimed.
- Rehearse on a preview: `/dev/now?at=2027-05-14T09:00+02:00` moves your browser's clock (never in production).

## Slowing down polling (if requests run high)

The app polls `/api/pulse` every 30 s at most (it backs off when nothing changes). To slow everyone down without a deploy:

```bash
pnpm exec wrangler d1 execute fredahead-eu --remote --command "INSERT OR REPLACE INTO app_settings (key, value) VALUES ('pulse_min_ms', '90000')"
```

Delete the row to go back to normal.

## Staying on the free plan

Workers and D1 stop at their free limits (the site errors until the next day) and never bill. **R2 bills past its free tier** (10 GB stored, 1M writes, 10M reads a month), so uploads are capped in `src/lib/domain/limits.ts`:

- 8 GB of photos across the site (everyone, admins too), leaving room for avatars, previews and backups.
- Per member: 1 GB of photos and 200 uploads per UTC day. Admins are exempt.
- 10 invites per member in use at once (pending or accepted). At the limit, members can ask for more; admins get a notification and approve on `/admin/invites` (+10 each time). Admins have no limit.
- The cron Worker deletes R2 objects nothing points at, one page of the bucket a night.

How full is it?

```bash
pnpm exec wrangler d1 execute fredahead-eu --remote --command "SELECT sum(photo_bytes) / 1e9 AS gb, max(photo_bytes) / 1e9 AS biggest_member_gb FROM user_stats"
```

Set up once in the Cloudflare dashboard (no code):

1. **R2 usage alert:** Manage account → Notifications → Add → "Usage Based Billing", product R2, storage over 8 GB, so you hear about it before any charge.
2. **Rate-limit rule** (one is free): the site's domain → Security → WAF → Rate limiting rules. Match URI path starts with `/api/`, 100 requests per 10 seconds per IP, action Block for 10 seconds. It stops a runaway script before it uses up the Worker's daily requests.

Never move media to a public R2 domain (it would bypass the Worker's request cap and make photos public), and set billing alerts before ever turning on Workers Paid.

## Backups and restores

- **D1 Time Travel** (built in, the last 7 days on the free plan) is the first choice for undoing a mistake:

  ```bash
  pnpm exec wrangler d1 time-travel info fredahead
  ```

  ```bash
  pnpm exec wrangler d1 time-travel restore fredahead-eu --timestamp=2026-12-03T12:00:00Z
  ```

- **Weekly SQL exports** (`.github/workflows/backup.yml`, Mondays 03:41 UTC, or run it by hand from the Actions tab):
  1. `wrangler d1 export fredahead-eu --remote` (no Worker CPU involved)
  2. stored in R2 at `fredahead-backups/sql/fredahead-<date>.sql`; R2 deletes them after 26 weeks
  3. **the restore drill**: the export is imported into a scratch database and checked (quick check, foreign keys, no missing migration, members present). The report (row counts, and on failure what wrangler said) is in R2 at `fredahead-backups/sql/fredahead-<date>.drill.md`, since it can quote production data; the run's summary only says whether it passed. A failed drill fails the run, and GitHub emails you.
  - Every PR also runs the drill on the database the end-to-end tests filled, so a schema change that breaks restores shows up before it merges.
- **Restoring an export** (when Time Travel's 7 days aren't enough):
  1. Fetch it:

     ```bash
     pnpm exec wrangler r2 object get fredahead-backups/sql/fredahead-2027-05-10.sql --remote --file backup.sql
     ```

  2. Check it and put it in an order an empty database accepts (the raw export puts rows before tables they reference, so it can't be imported as it is):

     ```bash
     node scripts/restore-drill.ts backup.sql --write restore.sql
     ```

  3. Import it into a new database, never over the live one:

     ```bash
     pnpm exec wrangler d1 create fredahead-restored
     ```

     ```bash
     pnpm exec wrangler d1 execute fredahead-restored --remote --file restore.sql --yes
     ```

  4. Point `database_name` in `wrangler.jsonc` and `workers/cron/wrangler.jsonc` at `fredahead-restored` in a PR, and merge it to deploy.
- The JSON files under `d1/` are from the cron Worker's old weekly backup (until 10 Nov 2026). R2 deletes them after 90 days.
- **Media** (photos, avatars) live in `fredahead-media-eu`, and deleted ones are removed nightly. Before a risky change, make a D1 Time Travel note:

  ```bash
  pnpm exec wrangler d1 time-travel info fredahead
  ```

- **The old database.** Production moved from `fredahead` (North America) to `fredahead-eu` (Western Europe) on 12 Nov 2026. `fredahead` is the copy from just before the move. Once the site has run fine for a couple of weeks, delete it:

  ```bash
  pnpm exec wrangler d1 delete fredahead
  ```

- **The old media bucket.** Media moved from `fredahead-media` (North America) to `fredahead-media-eu` (Western Europe) on 12 Nov 2026; the copy finished on 13 Nov and the code that read the old bucket is gone. If `fredahead-media` is still listed under R2, empty and delete it (R2 → the bucket → Settings → Delete bucket).

## If a database export leaks

Sessions, invites, login links and the card are stored as hashes, but two keys in `app_settings` are not:

- `cookie_key` signs the passkey sign-up and claim cookies: with it and the export's hashes, someone could join through an unused invite or claim the birthday account. Rotate it with a migration that deletes the row (as `drizzle/0015_rotate_cookie_key.sql` did): the deploy runs it and restarts the Workers, which keep the key in memory.
- `vapid_key` lets someone send members content-less pushes: rotate it as under Notifications if that happens.

## Members leaving

- Anyone can download their data and delete their account at `/settings/account` (account menu → Ditt konto).
  - The download is a zip made in their browser: a JSON file of everything they made, plus their photos.
  - Deleting removes their name, profile, passkeys, sessions and friendships. Their posts stay, signed "Före detta medlem", unless they tick "Ta också bort allt…".
  - The only admin can't delete their account (someone has to run the site).
- A group chat disappears with its last member.

## Notifications (Web Push)

- Members turn them on per device at `/settings/notifications`. iPhones need Fredahead added to the home screen first.
- A push says only how much is new ("2 nya notiser"), never what.
- The VAPID key lives in `app_settings` (`vapid_key`). To rotate it, delete the row and empty `push_subscriptions`, then run Deploy by hand (running Workers keep the key in memory); everyone then turns notifications on again.

  ```bash
  pnpm exec wrangler d1 execute fredahead-eu --remote --command "DELETE FROM app_settings WHERE key = 'vapid_key'; DELETE FROM push_subscriptions"
  ```

- Sends are logged as `push {"sent":…,"gone":…,"failed":…}` in Workers Observability.

## Dependency updates

Dependabot opens grouped PRs once a month (npm minor and patch versions together, majors one by one, GitHub Actions together). Each one runs the full CI and a preview; merge it when everything is green. `opui-css` is excluded: it's upgraded by hand, with the friction log ([`docs/opui-log.md`](opui-log.md)) open.

## Nightly housekeeping (cron Worker)

At 03:17 UTC it:

- removes composer photos that were never posted (after 24 h)
- removes expired sessions and finished phone-login requests
- deletes R2 objects queued in `r2_trash`

Its logs are in Workers Observability, under `fredahead-cron`.
