# Fredahead: plan

## Context

A small, invite-only, nostalgic social network built as a birthday present. At most about 50 friends will use it. Inspiration: 2000s Swedish communities (Playahead, stajlplejs) crossed with a Facebook-style timeline. It doubles as a real-world stress test of the user's own **Open Props UI v6** (`opui-css` 6.0.0-rc.2, repo `felix-bohlin/ui`).

- Repo `felix-bohlin/fredahead` is empty. Dev branch: `claude/loving-archimedes-561p64`.
- ~~Birthday / reveal: 3 Dec 2026.~~ **Launch moved (10 Nov):** no fixed date yet, maybe Q2 2027. The reveal is on launch day, set by an admin on `/admin/bp`; see the decision log.
- **Free tier only:** nothing that adds to the Cloudflare bill (user's rule, 10 Nov). No Durable Objects, Queues or paid plans; polling stays.
- The site must live **for years** at low traffic on free tiers that never pause.

## Decision log (after planning)

- **10 Nov — Vite+ adopted** (user asked "does it make sense to use vite plus?"). Probe: Vite+ 1.5.1 (MIT) bundles Vite 8.3.7 + Vitest 5.1 + Oxlint + Oxfmt; `vp build` / `vp dev` / `vp test` / `vp check` all pass with SvelteKit 3.2, adapter-cloudflare 8, Paraglide 3 and wrangler. `vite` is aliased to `@voidzero-dev/vite-plus-core` (peer warnings silenced). Oxfmt uses the same settings as felix-bohlin/ui (`semi: false`, width 80), so upstream ports need no reformatting.
- **10 Nov — SvelteKit 3 removed `$lib`**: imports use `#lib/...` subpath imports with explicit extensions.
- **10 Nov — adapter-cloudflare 8 no longer passes `platform`**: bindings and vars come from `import { env } from "cloudflare:workers"` (typed via `Cloudflare.Env` in `src/app.d.ts`). Anything in this plan that says `platform.env` means that `env`. Found because the dev-route guard silently never fired.
- **10 Nov — domain is fredahead.party** (not fredahead.se), registered on Cloudflare and attached to the `fredahead` Worker. Previews are Worker Previews at `https://pr-<n>.fredahead.party` (also on `pr-<n>-fredahead.felix-bohlin.workers.dev`) with their own D1/R2 (`previews` block in `wrangler.jsonc`); the separate `staging` env is gone. `fredahead.felix-bohlin.workers.dev` redirects to the custom domain so passkeys only see one RP ID in production. Local dev uses wrangler env `dev`.
- **10 Nov — opui-css 6.0.0-rc.2 published to `next`**; installed from npm (byte-identical to the vendored tarball, which is removed).
- **10 Nov — friction log moved to [felix-bohlin/ui#443](https://github.com/felix-bohlin/ui/issues/443)** (user's request). The issue body is the log and gets updated as the build goes; `docs/opui-friction.md` is gone.
- **12 Nov — friction log moved back to a file, [`docs/opui-log.md`](opui-log.md)** (user's request). The issue body had reached GitHub's 65,536 character limit, and every edit rewrote it whole. ui#443 stays as the library's index of the open entries, written by `scripts/opui-index.ts`, and each new entry is vetted with the `opui-vet` agent (see `AGENTS.md`).
- **10 Nov — `main` will be created by the user**; this branch gets rebased onto it and opened as a PR. D1/R2 are created by name in CI on the first deploy (no IDs in config).
- **10 Nov — first admin login = "Admin login link" workflow** (user's choice): a manual GitHub Actions workflow (`workflow_dispatch`, inputs: production|preview, username) creates the admin account on first run and writes a one-time 24 h login link into the run summary (repo is private). Locally, `pnpm admin:link` does the same against the local D1. Built with auth on 12 Nov.
- **10 Nov — required checks on `main`**: no ruleset API in this session, and rulesets on private repos need GitHub Pro; until/unless the user enables one, Claude only merges with `check` and `preview` green.
- **Day 2 notes:**
  - Usernames are stored lowercase (`[a-z][a-z0-9_]{2,19}`); no COLLATE tricks.
  - Deleting a subject: a `BEFORE DELETE ON subjects` trigger takes back what it earned its owner from others; the cascaded reactions/comments then can't find the owner, so nothing is counted twice (covered by an integration test that would catch a double decrement).
  - The route guard returns plain Responses (303 to `/login?next=…` for pages, 401 otherwise) so `securityHeaders` still decorates them.
  - `tests/` and `scripts/` are excluded from svelte-check (Node types would clash with Workers types); Vitest runs them and Oxlint lints them.
- **Day 3 notes:**
  - Passkey public keys are stored as base64url TEXT (migration 0003 rebuilt the then-empty table; D1 rejects `PRAGMA foreign_keys=OFF`, so the generated PRAGMAs were removed).
  - drizzle-orm 0.45's D1 `batch()` can't bind parameters of raw `db.run(sql)` items, so `assertInBatch(db, cond)` is built as `INSERT … SELECT`.
  - WebAuthn challenges live in a signed 5-minute cookie (HMAC key generated once into `app_settings`), so nothing touches D1 before a ceremony succeeds.
  - `/dev/*` exists only when `ENVIRONMENT=development` (previews are public URLs).
  - E2E: Chromium's virtual authenticator answers passkey autofill (conditional UI) by itself, so the tests cover autofill login and, separately, the button with autofill switched off.
  - Admin login links: `scripts/admin-link.ts` backs `pnpm admin:link`, the "Admin login link" workflow and the e2e tests.
- **Day 4 notes:**
  - Device link built as planned; codes use 2-9 + A-Z minus I, L, O, U, V (no lookalikes), shown as `K7P-3QX`, entered with OPUI OneTimeCode (`alphanumeric grouped`).
  - The account's language is applied at every login (passkey, admin link, device link) and saved when switched. It is deliberately _not_ re-synced on every request: the 60 s session cache would flip a just-switched cookie back.
  - App shell after OPUI's App shell block: sticky header, sidebar ≥ 56rem (container query), Drawer below, account Menu whose items are submit buttons for plain forms (language, logout) so they work without JS. Every Drawer has `oncancel={swallowClickThrough}` (`src/lib/client/click-through.ts`): a tap outside closes it as the finger lifts, and the tap's click would otherwise land on the link or button underneath.
  - Theme v1 for art direction: Fredoka (headings) + Nunito (body), self-hosted via @fontsource (OFL); warm orange; 10px radius; hard 3px offset shadows in warm ink; faint dotted background.
- **Day 5 notes:**
  - Profiles at `/u/[username]`: display name, presentation (plain text through the shared tokenizer: line breaks, auto-links with `rel="noopener noreferrer"`, @mentions linking to profiles; no `{@html}`), birthday day + month, "Invited by". Edited at `/settings/profile`.
  - Walls: anyone can write on any wall (2000 chars). A wall post's subject owner is its author, so reactions/comments credit the writer; the wall owner and admins can delete. Each wall post writes a `wall_post` event activity and notifies the wall owner (not on your own wall). Paging is `?before=<id>`, 20 per page, a plain link (Pagination gap).
  - `/members` lists everyone; the BP placeholder shows "Not here yet".
  - `/invites`: anyone makes single-use 14-day links with a private note; the link is shown once (only its hash is stored), with Copy and Web Share; revoke while pending. Shows "Don't invite <BP>! 🤫" while the BP is a placeholder.
  - BP placeholder: `/admin/bp` creates or renames the one `is_birthday_person` user (status `placeholder`, no credentials, can't log in). Its profile has a crown badge and a "hasn't arrived yet, the wall is open" note.
  - Seeding banner + meter on every page while the BP is a placeholder: wall greetings and members, cached per isolate for 30 s (cleared when the BP is saved). It vanishes when the BP claims the account.
  - Relative times ("nu", "5 min sedan", "igår 14:03") are rendered on the server with the request's `now` and ticked on the client every 30 s, with the full date in `<time title>`.
- **10 Nov — the birthday person is Fredrik Berg Anker** (user). Created in production via `/admin/bp` (username `fredrik`) before the seed release; test data keeps a made-up name.
- **Day 6 notes:**
  - Images are resized in the browser (`src/lib/client/images.ts`): photos 2048 px + 480 px thumbnail, avatars a centered 512 px square + 128 px. The canvas encodes **WebP, or JPEG where it can't** (Safari has no canvas WebP encoder), so no WASM encoder is shipped; the plan's `@jsquash/webp` fallback is dropped. Re-encoding strips EXIF (GPS). Transparent images go on white.
  - `POST /api/media` (one image per request, XHR for progress) sniffs the real type and pixel size from the header bytes (`domain/images.ts`, WebP VP8/VP8L/VP8X and JPEG SOF), checks sizes and limits, writes both files to R2, then records the photo in one batch with an album guard. If the batch fails, the R2 objects are deleted.
  - R2 keys have no extension (`p/<key>/f|t`, `a/<key>/f|t`); the content type lives in R2 metadata. Migration 0004 rewrote the photo-delete trigger and added `users_avatar_trash`. Deletes drain `r2_trash` right away (the cron Worker will sweep leftovers). adapter-cloudflare 8's dev shim has no `waitUntil`, so the drain is awaited.
  - `GET /media/[...key]`: members-only (401 for anyone else), `private, max-age=31536000, immutable`, ETag/304 via R2 `onlyIf`.
  - Albums: personal (owner adds) and shared (admins create, anyone adds). Album owners can delete photos others put in their album. "Photos added" events merge per member, album and hour (`coalesce_key` upsert).
  - Admins set the birthday person's profile picture on `/admin/bp` (the placeholder can't log in).
  - OPUI gap **File upload** built in `src/lib/opui-next/` (Svelte component + `file-upload.css` in `components.extended`): a label drop zone around a `.ui-sr-only` file input, previews, OPUI Progress, errors. Controlled (`items`, `onselect`, `onremove`); the app does the resizing and uploading.
  - Plurals use inlang's `plural` selector (`album_photo_count`), which compiles fine with the local plugin.
- **10 Nov — confirmations are toasts** (user): "Sparat!", "Publicerat!", "Fotot är borttaget." and the like use OPUI's Toaster (one in the root layout; `withToast()` / `confirmToast()` in `src/lib/client/toast.ts`). Problems stay inline next to the field, and content (a new invite link, a login link) stays on the page. Confirm dialogs go through enhance's `cancel()`, because `use:enhance` ignores `preventDefault()` from an `onsubmit` handler (a cancelled "Ta bort?" used to delete anyway).
- **Day 7 notes:**
  - `/` is the feed for members (the landing page stays for visitors): a composer, OPUI Tabs (Allt / Inlägg / Händelser) as a GET form, and pages of 16 by activity id (`?before=`).
  - Composer photos upload while you write (`purpose=post` → `unattached`, no album) and are attached in the post's batch, which checks they're yours and unused; the cron sweep will remove ones never posted.
  - Events so far: joined, wall post (with an excerpt), photos added (merged per hour, the four newest thumbnails). Others arrive with their features.
  - One `PostCard` for walls, the feed and `/s/[id]` (the subject permalink: posts show, photos redirect). Edit is a plain page (`/s/[id]?edit=1`), "redigerad" is shown after an edit.
  - Possessives come from `possessive(name, locale)` ("Lars vägg", "Annas vägg", "James' wall"), so messages no longer hard-code "s".
  - OPUI Tabs needed `overflow="wrap"`: the default scroll layout assumes a panel per tab and clips the labels without one (logged in ui#443).
- **Day 8 notes:**
  - Reactions prototype (`src/lib/opui-next/components/Reactions` + `css/reactions.css`, upstream shape): a `<form>` of `aria-pressed` submit buttons whose value says what should happen (`cake:add` / `cake:remove`), so repeated or late submits can't flip a reaction back; a "+" button opens a horizontal Menu (backported `ui-horizontal`, `css/menu-horizontal.css`) of all ten. It works without JavaScript (native popover commands + form post + redirect back to `#s-<id>`). This replaces #422's custom element + checkbox approach for the upstream PR.
  - `ReactionBar` enhances it through `{@attach fromAction(enhance, …)}`: ignores clicks while one is saving (`aria-busy`), closes the picker, refreshes the page data in place (no optimistic counts) and announces "Du reagerade med Tårta." in the form's live region. Failures are a critical toast.
  - Reactions on posts, wall posts, photos and comments; the owner gets one notification per item (`reaction:<id>`) that counts up and turns unread again. Who reacted: hover a pill (or focus it from the keyboard) for a tooltip of the names behind that reaction, which also describes the pill to screen readers. Hold a pill (long press, or right-click / the menu key) for a bottom Drawer of everyone, one for the whole app (`ReactorsDrawer`). Both are fed by `/api/reactions/<id>`. Without JavaScript a "Vem reagerade?" link goes to a plain page instead (`/s/<id>/reactions`).
  - Comments are flat (posts and photos only), take reactions, and can be deleted by their author, the owner of what they're on, and admins. The feed and walls show the latest two (window function) with "Visa alla N kommentarer".
  - `/s/<id>` is the action hub: `react`, `comment`, `delete` (posts, comments, photos), all redirecting to a `back` path; enhanced forms refresh in place when that's the current page (`withToast` and the comment form), so nothing jumps to the top.
  - E2E covers both with and without JavaScript. Without JavaScript, Playwright's "stable" check stalls (it polls animation frames), so that test clicks with `force`.
- **Day 9 notes:**
  - `/notifications`: one row per group (wall post, reactions per item, comments per item, joined via your invite, new login), newest first, unread tinted. Opening the page marks read up to the newest it showed (a fetch to `?/read`; a button without JavaScript), so anything arriving meanwhile stays unread.
  - Pulse: `GET /api/pulse` is one SQL statement (unread count, newest activity id, `app_settings.pulse_min_ms`), no writes. The client loop (`src/lib/client/pulse.svelte.ts`) polls every 30 s, backs off to 1 and 2 minutes when nothing changes, pauses in hidden tabs and polls right away when shown. The server minimum can slow everyone down without a deploy.
  - Unread badges: a red count on "Notiser" in the nav and a bell with an OPUI Badge in the header (phones don't see the drawer). The layout loads the pulse too, so the badge is right on first paint.
  - Feed: a "Det finns nytt i flödet · Visa" pill when the pulse sees a newer activity than the page loaded with; it refreshes in place.
  - Bug caught by the e2e test: an `$effect` that called `pulse.start()` subscribed to the store it reads, so every poll re-ran it and reset the badge to stale data; it runs untracked now.
  - Ids: with the default random source, `newId()` only goes up within an isolate (Workers freeze `Date.now()` per request), so rows built together can't collide (it was a CI flake).
- **Day 10 notes:**
  - Cron: adapter-cloudflare writes the app Worker with `fetch` only, so a second small Worker (`workers/cron`, same D1 and R2) runs at 03:17 UTC. It sweeps never-posted composer photos, expired sessions, old device links and the R2 trash; on Mondays it writes a logical JSON backup of every table to `fredahead-backups` (90 days kept). Not GitHub scheduled workflows: those stop after 60 days without repo activity, and the site should last years. The logic is in `services/maintenance.ts` with integration tests; CI dry-runs the bundle and `deploy.yml` deploys it.
  - Backups aren't gzipped (CPU: a free cron run gets 10 ms). If data outgrows that, split the dump per table.
  - Friendly bilingual error page (404, 403, other).
  - Accessibility: axe (WCAG 2.1 A/AA, serious and critical) on the login page and eight member pages in light and dark mode is part of the e2e suite. It found one problem: the orange wordmark on the light header, which now uses `--ui-primary-text`.
  - `docs/runbook.md`: deploys, admin login, the birthday person, the polling brake, backups and restores.
- **Day 11 notes (gap components, first versions in `src/lib/opui-next/`):**
  - **Empty state** (`EmptyState` + `empty-state.css`): icon, title, a line of help, actions; dashed outline. Used on the feed, walls, albums and notifications.
  - **Load more** (`LoadMore` + `load-more.css`): a link to the next cursor page (works without JavaScript); with `onloadmore` it appends in place, is busy while loading and announces "Fler har laddats." The feed uses SvelteKit's `preloadData()` for the next page's data.
  - **Skeleton** (`Skeleton` + `skeleton.css`): text lines, circle, rect; shimmer only without reduced motion. Behind lazy photo tiles and queued upload previews.
  - Confirmation toasts now replace each other (`confirmToast` dismisses the previous one): a burst of saves stacked toasts over the page and covered buttons (found by an e2e test; OPUI's Toaster has no limit).
- **Day 12 notes (friends and status):**
  - Friend requests: request, accept, decline, cancel, unfriend (pure transitions in `domain/friends.ts`). Asking someone who already asked you accepts. Placeholders (the birthday person before the reveal) can't be asked. Unfriending also ends a best friendship between the two.
  - Requests notify (`friend_request`, removed once answered); accepting notifies the asker (`friend_accepted`) and writes a "now friends" event.
  - Profiles: friend buttons for each state, a "Vänner · N" row of avatars (12, then "Visa alla" → `/u/<name>/friends`).
  - Status line (80 characters, one line) set from your own profile; shown under your name and as a feed event, merged per person and hour so tinkering doesn't flood the feed.
- **Day 13 notes (best friends):**
  - Pure rules in `domain/best-friends.ts` (asking needs friendship; accepting ends both sides' current best friendships; reunions are "regained"; ending alone), with a 500-step random-sequence test that pairs stay mutual and exclusive.
  - One outgoing request at a time (asking someone else replaces it); asking back accepts. Every change is one guarded batch that lets exes go before the new pair is set (the unique index on `best_friend_id` requires that order), keeps `bf_history`, and refuses if the two stopped being friends meanwhile.
  - Feed: a "Friendship ended with Mudasir" meme card per side that dropped someone ("Now Erik is my best friend", or "Friendship regained with …" on a reunion), a solo card for a breakup, a compact row for a brand-new pair. The meme lines stay in English (it's the meme); the caption is translated.
  - Notifications: asked (💖), accepted, and 💔 for the one dropped. Profiles show "Bästis: …" and warn before you ask or accept whom you'd drop.
  - E2E tests that click right after navigating now wait for `html[data-hydrated]` (set by the root layout): before hydration, enhanced forms post the no-JavaScript way, without toasts.
- **Day 14 notes (private messages):**
  - One conversation per pair with a read pointer for each side, so "unread" and "seen" need no per-message rows (`domain/messages.ts`). Sending moves the sender's pointer; reading only moves forward and never past the last message; deleting a message moves the conversation's "last message" back (no phantom unread).
  - `/messages`: the inbox (newest first, unread in bold with a dot, "Du:" prefix) and a "new message" picker; `/messages/<name>`: OPUI Messages/Message bubbles (outgoing on the right), reactions on messages (only the two in the conversation can react or see who did), delete your own, "Sett ✓" under your last message once read. Profiles get "Skicka meddelande".
  - Freshness: the open thread refreshes every 6 s while visible (`depends("pm:thread")`); unread conversations are part of the one pulse statement and badge "Meddelanden" in the nav.
  - The birthday person's placeholder can't receive messages (they can't log in yet).
- **Day 15 notes (shoutbox and @mentions):**
  - **@mentions notify:**
    - Posts, wall posts, comments and shouts notify the active members they name: once each, at most 10 per text, never the author.
    - People who already get a notification for the same thing are skipped (the wall owner, the author of what's commented on).
    - Editing a post notifies only the newly named.
    - Placeholders (the birthday person) can be named but aren't notified.
  - **Autocomplete:** `client/mention-autocomplete.ts`, attached to the post, wall post, comment, post edit and shout fields.
    - A listbox popover in the ARIA "list autocomplete" pattern, using `aria-activedescendant` (the field keeps focus); arrow keys, Enter/Tab and Escape (Escape closes the list, not the drawer).
    - Members come from `/api/members`, fetched once per page load. Usernames match first, then name words; accents don't matter.
    - It stands in for OPUI's planned Combobox (upstream after the birthday).
  - **Shoutbox:** one line per shout (300 chars), latest 200 shown, a 1.5 s per-person cooldown; authors and admins delete.
    - Placement: a side column on the home page from 76rem, a floating "📣 Shoutbox" button (just the 📣 below 40rem, on deep green instead of the primary orange so the orange emoji stands out) opening a bottom Drawer elsewhere, and `/shouts`, which is what the button links to without JavaScript.
    - Freshness: one shared client store polls `/api/shouts?after=<id>` every 12 s, only while a shoutbox is mounted and the tab is visible. The pulse carries the newest shout id, so the button shows a dot for news (last seen is kept in localStorage).
    - Only the visible shoutbox is mounted, so shout ids stay unique.
  - Chat-style times are Stockholm time on server and browser alike (`shortTime`), so they don't shift at hydration; the message thread uses the same helper.
  - The shoutbox component is loaded on first open (drawer) or when the wide home layout shows it, so it isn't in every page's JavaScript.
- **Day 16 notes (points, levels, leaderboard, visitor log):**
  - **Points:**
    - `src/lib/config/points.ts` is the one file to tune: points per counted thing (posts, comments, reactions given and received, photos, friends, unique visitors, votes, shouts, …) and levels with Swedish/English titles.
    - **It ships with placeholder values until the real ones are chosen.** A unit test validates it: whole numbers, levels in order starting at 0, both titles.
    - Points are worked out from `user_stats` when shown, in SQL for the leaderboard (`pointsSql`/`levelSql`) and in TypeScript elsewhere, so a config change re-scores all past activity at once.
  - **Level-ups:**
    - `users.level_reached` (migration 0005) remembers the highest announced level, so each level-up is posted once, as a `level_up` feed event: "Anna nådde nivå 3: Stammis 🎉".
    - Checks run in the root layout (full page loads and after form posts) for the viewer, and in the nightly cron for everyone.
    - When the config changes (a hash kept in `app_settings`), everyone's level is quietly re-baselined instead of flooding the feed.
  - **Where levels show:** the profile ("Nivå 2: Hälsar på · 31 poäng" with an OPUI Progress bar and "n poäng kvar till …"), the members list, and `/leaderboard` (OPUI Table: shared places on ties, medals, your row marked, plus every level listed). The nav has a new 🏆 "Topplista".
  - **Visitor log:**
    - The last 10 unique visitors, visible to everyone, with times; your own visits don't count, and deleted members are left out.
    - The page records the visit with a POST after it's shown, because hovering a link preloads the page and that isn't a visit.
    - A repeat visit moves the visitor up at most once per 15 minutes to save D1 writes, and the first visit counts toward "unique visitors" points.
- **Day 17 notes (polls and profile theming):**
  - **Polls:**
    - A poll is a timeline post of kind "poll": its question is the post text, so reactions, comments and @mentions work as usual.
    - The composer has a `<details>` "📊 Gör en omröstning" with six option fields and "Pågår" (until further notice, 1 day, 3 days, 1 week). It works without JavaScript; filling in any option makes the post a poll.
    - Rules (`domain/polls.ts`): 2–6 options of ≤80 characters, no duplicates, no photos. One vote per person, final. Results show once you've voted, or for everyone after the end.
    - Votes aren't secret (12 Nov): with the results you see who picked what ("Vem röstade vad?"), and the vote button says so ("Psst! Rösterna är inte hemliga."). The names only reach the page once the results show.
    - Results are OPUI Progress bars whose percentages add up to exactly 100, with the leader in bold and your vote marked.
    - The nightly cron posts a "poll ended" feed event and notifies the author once.
  - **Profile theming:**
    - `/settings/theme` (account menu and a 🎨 button on your own profile) offers:
      - a color (8 named swatches or your own via `<input type=color>`);
      - light, dark or follow the visitor;
      - a heading font: Fredoka, Nunito, Playfair Display, Pacifico, Comic Neue or Press Start 2P (self-hosted, latin subsets);
      - a vibe: chunky (the site's), soft or glossy.
    - It works as a plain form, with a live preview when JavaScript is on, and can be reset to the site's look.
    - The profile's `<main>` becomes a `.ui-palette` scope (plus `.ui-dark`/`.ui-light` and `fh-vibe-*`) with `--ui-palette-source` and `--ui-font-heading` inline.
    - Values are validated strictly (`#rrggbb` and fixed lists), on save and again when read, since they end up in a style attribute.
    - **The cssTarget guard:** `theme.spec.ts` checks that a dark-themed profile on a light page really is dark. That only holds while Vite keeps `light-dark()` (`build.cssTarget`).
- **Day 18 notes (the reveal and birthdays):**
  - **The card:**
    - `/admin/bp` → "Skapa kortet" makes a one-time claim link (`users.claim_token_hash`); a new card cancels the old one.
    - `/admin/bp/card#<token>` is a printable A6 card ("Grattis, Fredrik!", QR code, "Skanna koden med mobilkameran"). The token travels in the URL fragment, so it never reaches the server or its logs, and the QR is drawn in the browser (uqr).
    - Print styles hide everything but the card.
  - **The claim:**
    - `/claim/<token>` (public, GET without side effects) greets the birthday person, and "Kom in!" runs a passkey registration with purpose "claim" on their existing account (its WebAuthn handle).
    - One batch, guarded on the token: the account turns active, becomes a co-admin (the crown was already permanent), gets the passkey and a session; a "🎂 … är här!" feed event; a `bp_arrived` notification for every member.
    - The card works once. Afterwards the link says "already used, log in as usual".
  - **The splash:** `/reveal` (for the birthday person only) has CSS-only emoji confetti (off with reduced motion) and what the friends made (members, wall posts and writers, photos; zeros hidden), then "Till din vägg".
  - **Birthdays:**
    - Stockholm days; 29 Feb birthdays move to the 28th in other years (`domain/birthdays.ts`).
    - The nightly cron (03:17 UTC) posts "🎂 Anna fyller år idag! Skriv på väggen" once a year.
    - The home page shows a banner per birthday (a different one for yourself), and the profile shows a crown and "Fyller år idag!".
    - On 3 Dec a site-wide banner says "Idag fyller Fredrik år! Grattis!".
  - **Rehearsals:** outside production, `/dev/now?at=2026-12-03T09:00+01:00` sets a cookie that moves this browser's clock for the banners and crowns (`?reset` clears it). Production always uses the real time.
- **10 Nov — launch pushed, "as much time as we need"** (user). Decisions:
  - The reveal is on **launch day** (user's choice over "his next birthday"): a short secret for friends, so less risk of a leak.
  - Nothing may add Cloudflare cost. Web Push only if it fits the free plan; no live WebSockets.
  - New feature: **group chat**.
  - Order: known bugs + the reveal setting → group chat → built to last (deletion, export, restore drill, dependencies) → devices and accessibility → Web Push → a keepsake book → upstream OPUI components as they land.
- **Day 19 notes (launch day and known bugs):**
  - **Launch day is a setting:** `app_settings.reveal_date` ("YYYY-MM-DD", Stockholm), set on `/admin/bp` with the birthday person's own birthday. Until it's set, the secret banner says "snart" and no banner shows. A date that has passed is refused.
    - The splash and the site-wide banner say "Grattis på födelsedagen" only if launch day is their birthday; otherwise "Grattis i efterskott".
    - `src/lib/config/reveal.ts` is gone; `isRevealDay(now, date)` takes the date.
  - **Reactions:** pills are keyed by emoji (the value flips between add and remove, and a new element dropped focus); focus moves to the add button when the pill you pressed goes away; the pills are a labelled group (`role=group`, not a labelled form: that would be a landmark per post); pressed pills use Highlight in forced colors.
  - **Feed paging:** with JavaScript, "Visa äldre" grows the newest page through `?pages=N` (at most 10), so a refresh, Back or a reaction's reload keeps what was loaded, and counts on older posts stay fresh. At the end, focus moves to "Det var allt". Without JavaScript, `?before=` pages have a "Visa nyare" link to the full page above.
  - **Photo uploads:** a photo removed while it's being made smaller isn't uploaded, and one removed mid-upload is aborted; post photos keep the list's order; the same photo picked twice is added once; when more are picked than fit, a toast says how many were left out; failures are announced once (one polite live region), not as an alert per row.
  - **Empty states:** `EmptyState` takes `label`/`labelAs` (not `title`, a native attribute); the feed's Inlägg and Händelser tabs have their own copy; no copy says "ovanför"/"nedan"; an empty album you can add to shows one drop zone that says it's empty, not two dashed boxes; the invites page's empty message is a paragraph, not a list item.
- **Day 20 notes (group chat):**
  - **Rules** (`domain/groups.ts`):
    - A name (1–40 characters) and at least two other active members; at most 30 people. With one other person, it's a private message.
    - Any member can add people and rename the group; anyone can leave. The last one out deletes it, history included.
  - **Tables** (migration 0006): `group_chats`, `group_members` (each member's read pointer is on their row) and `group_messages`.
    - Texts are subjects (`kind = group_message`), so reactions work.
    - The lines between texts ("Anna lade till Erik", "… lämnade gruppen", "… döpte om gruppen till …") are rows of their own kind. They don't make a group unread.
  - **Unread and seen:** the Meddelanden badge counts private conversations and groups with unread texts (part of the pulse statement, still no writes). Under your latest text: "Sett av Anna och Erik".
  - **Notifications:**
    - Being added notifies you, once per group.
    - An @mention notifies only members of the group (suggestions come from the usual autocomplete).
    - Reactions on messages, private or group, now say "reagerade på ditt meddelande". `/s/<id>` for a message redirects into the conversation, for the people in it only. Before, a reaction on a private message linked to a 404.
  - **Pages:**
    - `/groups/new`: a name and a list of people to tick, with a search filter when JavaScript is on.
    - `/groups/<id>`: the thread, refreshed every 6 s while visible. "Gruppen" settings: rename, add people, leave.
    - The inbox lists private conversations and groups together, newest first.
  - **D1 trigger depth:** a fourth "delete my subject" trigger on a child of `subjects` (like `pm_messages_subject_delete`) made every subject delete fail with "triggers nested too deep", PMs included. So group messages have no such trigger: they're removed by deleting their subject, and a group's subjects are deleted before the group. Stats triggers are fine.
  - **Markup:** OPUI `Messages` is an `<ol role="list">`. The private thread had a `div` inside it (invalid); now everything in it is an `li`, including the group lines.
  - **Label in name:** linked initials avatars and the account menu button had `aria-label`s that didn't contain the visible initials (axe `label-content-name-mismatch`, WCAG 2.5.3). The initials are now `aria-hidden`, with the name as visually hidden text.
  - **Branch history:** pushing the branch reset onto the squashed `main` needs a force push, which isn't allowed here. Instead, the old branch tip is merged in; its tree equals `main`'s, so the PR shows only the new work.
- **Day 21 notes (built to last):**
  - **Your data** (`/settings/account`, "Ditt konto" in the account menu): "Ladda ner allt" fetches `/settings/account/export.json` and your photos, and zips them in the browser (`client/zip.ts`, store-only, CRC-32 tested), so the server only serves the downloads. Without JavaScript, the JSON is a plain link.
    - The export has your profile, posts (feed and walls), comments, albums and photos (with URLs), private conversations (both sides), what you wrote in groups, shouts, reactions and friends.
  - **Deleting your account** (`services/account.ts`), confirmed by typing your username:
    - Always: credentials, sessions, login links, friendships, requests, group memberships (groups left empty go, subjects first), your visits, unused invites and your notifications are deleted. The row stays, with `status = deleted`, `username = gone_<id36>`, the name "Före detta medlem" and nothing personal, so content can say who wrote it without saying who. The avatar trigger queues the picture for deletion.
    - "Ta också bort allt…": your subjects (posts, comments, photos, messages), shouts, personal albums, reactions and poll votes go too. Triggers fix everyone else's counts.
    - The last active admin can't delete their account.
  - **Backups moved off the Worker:** the cron Worker's weekly JSON dump is gone (it ran in a 10 ms CPU budget that a growing database would outgrow). Instead `.github/workflows/backup.yml` runs `wrangler d1 export --remote` weekly, stores the SQL in R2 for 26 weeks (an R2 lifecycle rule), and runs the **restore drill**.
    - **The drill** (`scripts/restore-drill.ts`): imports the export into a scratch local D1 and checks quick_check, foreign_key_check, no pending migrations, and active members, then writes a Markdown report.
    - **What the first drill found:** the raw export can't be imported. It writes each table with its rows right after it, so rows arrive before tables they reference ("no such table: main.subjects"). `scripts/sql-dump.ts` splits the dump, respecting quotes and trigger bodies, and orders it: tables, then rows, then indexes and triggers. Triggers last means restored rows don't fire them, and the counters come back as rows.
    - D1 refuses `PRAGMA integrity_check` ("not authorized"); `quick_check` is allowed.
    - **CI runs the drill on every PR**, on the database the e2e tests filled (57 members, every table). `d1 export` has no `--persist-to`, so CI copies the e2e state into the default location first.
  - **Dependabot:** monthly grouped PRs for npm (minor and patch together) and GitHub Actions. `opui-css` is excluded and upgraded by hand.
- **Day 22 notes (phones, offline, copy):**
  - `src/service-worker.ts` shows `static/offline.html` when a navigation fails, and caches nothing else. Workers static assets redirect `/offline.html` to `/offline`, and a browser refuses a redirected response for a navigation (`ERR_FAILED`), so the service worker stores a fresh copy of the page body.
  - Playwright projects: `phone` (Pixel 7) and, in CI, `iphone` (iPhone 15, WebKit) run `mobile.spec.ts`. That covers the menu drawer, a post and a reaction, the shoutbox sheet, no sideways scrolling on seven pages, and the offline page (Chromium only).
  - 39 Swedish copy fixes from a review.
- **Day 23 notes (screen readers):** a review of what axe can't catch (24 findings, reasoned from code; no real screen reader yet). Fixed:
  - **Focus after enhanced forms:** SvelteKit 3 moves focus to `<body>` after every successful action, and `update()` can't opt out.
    - `client/focus.ts` takes a note before the submit and puts focus back, or, if the element was removed (a delete), on the next item, the previous one, or the list.
    - `withToast` and the new `keepFocus` use it. Chat and the composer go back to the text field; failed submits focus the first invalid field.
  - **Closing on navigation:** the menu drawer, shoutbox sheet and account menu close on navigation (`onNavigate`). Otherwise the new page sat inert behind a modal dialog, and its title was never announced.
  - **A skip link** to `#fh-content`.
  - **The bell** has its unread count in its name.
  - **The feed:**
    - The tabs are a named `radiogroup` (OPUI's `Tabs` is a plain div, where `aria-label` is ignored), and changing tab is announced.
    - It has an `h2` "Flödet", so posts' `h3`s follow h1 → h2.
    - PostCard takes `headingLevel` (2 on the post page).
  - **Comments** sections are no longer named landmarks (one per post).
  - **The shoutbox:**
    - Its log becomes polite only after the first list is in, so it doesn't read 200 shouts on load. It's silent in the home page's side column.
    - Deleting a shout is announced inside the sheet (the toaster outside a modal dialog is inert), and focus moves to the next shout.
  - **Threads:**
    - Your own messages are authored "Du" (OPUI hides the header visually).
    - New messages from others are announced in a status.
    - The composer, not the last bubble, is kept in view.
    - Group event lines start with a hidden "Händelse:".
    - An empty message shows an error.
  - **Device link:** the code is announced letter by letter and focused.
  - **Live regions** that were created together with their text (login, security) are permanent now.
  - **Context for "Ta bort"/"Redigera":** they say whose post, comment or message (hidden text after the visible word). Avatar links that repeat a name link next to them are `tabindex=-1` and `aria-hidden` (`UserAvatar decorative`).
  - **@mention suggestions:** the highlighted option is spoken through the status (VoiceOver and JAWS ignore `aria-activedescendant` on a plain field), Tab moves on instead of choosing, and the insertion is confirmed.
  - **Photos:**
    - The photo page has an `h1` and a title per photo.
    - The full-size link keeps the image's alt.
    - Uncaptioned grid photos are "Foto 3 av 20".
    - Album and photo pages are checked with axe in `photos.spec.ts`.
  - **Uploads** announce when a batch is done; avatar errors are announced.
  - **Polls** use short names (the question is the post right above), and focus moves to the results after voting.
  - **The new-group search** says how many match, and its error is linked and focused.
  - **Busy buttons** use `aria-disabled`, so they keep focus.
  - **Open (a11y follow-ups):**
    - A comment or poll vote that fails from the home feed navigates to the post page and loses the error.
    - The best-friend `bfProblem` isn't rendered.
    - Poll errors attach to the main text field.
    - Pagination pages (notifications, albums, threads) share a title.
    - Edit mode doesn't move focus to the field.
    - Removing a picked photo doesn't move focus.
    - "Visa äldre" doesn't focus the first new post.
    - The shout input could be a real `combobox`.
    - A pass with VoiceOver and NVDA on real devices.
- **Day 24 notes (Web Push, on the free plan):**
  - **Empty pushes:** pushes carry no payload. An encrypted payload (RFC 8291) costs an ECDH key agreement and AES-GCM per device, so a group message to 29 people would be about 15 ms of CPU, over the free plan's 10 ms. An empty push needs only the VAPID header (one ES256 signature per push service per hour, reused per isolate).
  - **The service worker** then fetches `/api/push/summary` and shows one notification ("2 nya notiser · 1 oläst konversation") that each push replaces (`tag: "fredahead"`). It never says _what_ is new: lock screens are public, and the birthday person's phone is one too.
  - **VAPID key:** a P-256 pair generated on first use and kept in `app_settings` (`vapid_key`), like the cookie key, so there's nothing to provision.
  - **Who gets one:** services call `wantPush(userIds)` after writing a notification or a message, and `hooks.server.ts` sends after the response (`waitUntil`), never to the person who acted.
    - `AsyncLocalStorage` (with `nodejs_compat`) scopes the queue to the request. Outside a request (tests, the cron Worker) `wantPush` does nothing.
    - At most 30 recipients per request: Workers free allows 50 subrequests.
  - **What pushes:** wall posts, comments, mentions, friend and best-friend requests and answers, being added to a group, invitees joining, and private and group messages. Reactions don't (too chatty), and neither do cron events (polls ending, birthdays).
  - **Subscriptions:** `push_subscriptions` (migration 0007), one row per device. A device that switches member moves over. A push service's 404/410 deletes the row. A logged-out device's service worker gets 401 from the summary and unsubscribes. Deleting your account removes them.
  - **Settings:** `/settings/notifications` (account menu → Aviseringar) turns it on or off for this device. On an iPhone or iPad tab, it explains Add to Home Screen first (iOS only allows push for installed web apps).
  - **Icons:** PNG app icons (192, 512, maskable 512, apple-touch-icon 180), rendered from the favicon's design, for home screens and notifications.
- **Day 25 notes (the keepsake book):**
  - `/u/<username>/book`, for the wall's owner and for admins (so the book of the birthday person's wall can be made before the big day). It's linked from your own profile ("📖 Gästboken") and from `/admin/bp`.
  - It shows every wall greeting, oldest first, with photos, reactions and comments, and optionally one album at the end (your own or a shared one, picked with `?album=`).
  - It's a cover page, then the greetings, then the album, each part starting a new page. A greeting never splits over two pages, and the app's frame and the book's tools are hidden in print.
  - "Skriv ut eller spara som PDF" opens the browser's print dialog, so the PDF costs the server nothing but one page load and the photos.
  - Capped at 1000 greetings and 300 album photos.
- **Day 26 notes (theme v2, "Klistermärke"):**
  - **Why:** after day 25 the site worked but still wore the day-4 draft theme, so it read as unfinished ("I'm still on day 7 when it comes to what it looks like"). Three directions were mocked as CSS overrides on a seeded local copy (Fräsch: modern and soft; Klistermärke: refined stickers; Glans 2004: glossy). The user picked Klistermärke.
  - **The look:** cards are stickers (near-white, ink outline, hard 4px offset shadow) on dotted cream paper. There's an orange header bar with ink text, a yellow highlighter behind page headings, the current menu item as a tilted yellow sticker, pill buttons, and mint and pink boxes (the shoutbox, profile panels, incoming messages).
  - **Tokens:** everything is in `theme.css`, derived from `--ui-palette-source`, including Fredahead's own `--fh-*` tokens (`--fh-page`, `--fh-header`, `--fh-highlight`, `--fh-mint`, `--fh-pink`, `--fh-cover`, `--fh-ink`, `--fh-hairline`). They're declared on the same `:where(html, .ui-palette, …)` selector as OPUI's tokens, so a themed profile recomputes them with its own color: a blue profile gets blue cover stripes and its own accent set. The accents are fixed turns round the color wheel from the source (+45° highlight, +115° mint, +300° pink).
  - **Page vs. card:** OPUI's outlined Card paints `--ui-surface`, the same token as the page, so cards vanished into the background. `--ui-surface` is now the card color and the page has its own `--fh-page`.
  - **Links:** OPUI only styles links inside `.ui-rich-text`/`.ui-link`, so every other link was browser blue. App links now get the ink color through a zero-specificity `:where()` rule, and names (posts, events, shouts, visitors, leaderboard) are bold ink that underlines on hover.
  - **The composer:** its behavior (the "+" menu with Foton and Omröstning, and polls edited in a dialog) came from a parallel session and landed on `main` first. This branch only dresses it: a card of its own, with your avatar beside the "Vad händer?" label (decorative; the field is still named by the label text alone).
  - **The profile:** a striped cover in the owner's color, a 7rem avatar over its edge (on phones, the name goes under it). On wide screens friends, visitors and albums sit in a side column next to the wall. The wall's form looks like the timeline composer.
  - **Vibes:** "soft" and "glossy" now also set `--ui-shadow-surface`, since cards use it.
  - **Checked by hand:** light and dark, the phone layout, and themed profiles (blue/brutalist, pink/dark/soft, green/light/glossy). The screenshots came from a local copy seeded through the UI.
- **11 Nov — photo albums removed** (user: people would fill the free plan's database and storage limits with albums when the space is better used elsewhere). Photos now only come with posts (up to six). Gone: `/albums[/id]`, the profile's album panel, the book's closing album, "photos added" feed events, the album fields in the account export. `/api/media` only takes photos with `purpose=post`. The photo page has no newer/older links any more; it links back to its post, and deleting a photo goes there. Migration 0010 deletes every album photo the way a deleted photo goes (subject first, so triggers fix counts and queue the R2 files), the albums and their events, and the `photos_album` index. The `albums` table and `photos.album_id` stay, empty: SQLite can't drop a foreign-key column without rebuilding `photos` and its triggers.
- **11 Nov — Portalen, a second site style** (from a grilling session over a screenshot of an old LunarStorm-style portal: "can we lift its spirit into ours?"). Decisions: a second site-wide style next to Klistermärke, picked by each member (not replacing it); page layouts stay as they are; our own details (no copied logos, mascot or names). Pixel tab menus, title-bar side boxes and arrow buttons were explicitly left out.
  - **The look** (`styles/portal.css`, `html.fh-style-portal`): teal bars on an orange page, white boxes with 1px frames and a small bevel, 2px corners, small Verdana, caps headings, the logo in Press Start 2P with Fredde the mascot (`Mascot.svelte`, a placeholder SVG: a round head with spiky hair and headphones), star bullets. Dark mode: navy page, deep teal bars, orange accents. Everything derives from `--ui-palette-source`; the page is the source's opposite hue (teal ↔ orange), so a themed profile seen in Portalen gets its own bars and an opposite page.
  - **Picking it:** Stil & tema (`/settings/theme`, formerly "Pimpa profilen") has a "Sajtens stil" section above the profile theme. Stored in `users.site_style` (migration 0011), read with the session (so the server puts the class on `<html>` before first paint); saving drops the cached session.
  - **Profile vibes:** a fourth vibe, "portal", gives any profile Portalen's shapes; in Portalen, "brutalist" profiles keep Klistermärke's shapes, and soft/glossy keep theirs.
  - **New in both styles:** "LAJV!" (`Ticker.svelte`, `/api/ticker`): a strip under the header scrolling the latest shouts and happenings (two shouts, then one event), loaded after the page and again when the pulse sees something new; paused on hover/focus, static with reduced motion; hidden on the chat view, /shouts and the reveal. The member counter (`MemberCounter.svelte`): odometer digits in the header (in the menu drawer on phones) that roll up when someone joined since this browser last looked. "Mitt humör": an optional mood from a fixed list of 12 (`domain/moods.ts`, `users.status_mood`) set with the status; a mood alone is a status too; shown on the profile, hover card, member list, feed and ticker. Poll results as two bars an option: your friends' votes vs everyone else's ("Dina polare"/"Resten", `splitResults`). "I rampljuset" (`Spotlight.svelte`): eight random active members' pictures on the start page, those with a picture first.
- **10 Nov — passkey spike passed in workerd**: `@simplewebauthn/server` 14.1 register + two logins verified locally through a Chromium virtual authenticator (`/dev/passkey`, 404 in production). Workers freeze timers during execution, so CPU numbers wait for the first deploy (Workers Observability).
- **12 Nov — production D1 moved to Western Europe** (user: pages took 1–3 s; the dashboard showed the database in North America). CI had created it from a US GitHub runner with no location hint, so every query crossed the Atlantic, several times per page. D1 can't move a database, so the next deploy copies `fredahead` into a new `fredahead-eu` (`--location weur`) with `scripts/ci/move-d1.ts`: export, the restore drill's reorder and checks, import, row counts compared, the new database deleted again on any failure. It runs right before the Worker deploy; writes in the minute between export and deploy are lost. The old `fredahead` stays untouched as a fallback, to be deleted by hand later. Local dev keeps the name `fredahead`. Done in deploy run 94 (20:07 UTC), with no rows written during the gap. Two lessons for restores: remote D1 checks foreign keys row by row during an import (the export's `defer_foreign_keys` doesn't hold), so `restoreOrder` now inserts parent tables first and sets `users` self-references afterwards, and the drill imports without the deferral; and D1 refuses a `UNION ALL` of 35 terms.
- **12 Nov — media closer to members** (user: avatars feel slow; "do both"). Avatars were already small (128 px thumbnails, a few KB), so the cost was the trip, not the bytes. (1) `/media` now answers from a named Cloudflare cache in the serving data center, only after the members-only guard, and gives the browser the same private, immutable copy as before. (2) The R2 bucket had been created from a US runner like D1, so media moves to `fredahead-media-eu` (`--location weur`). Wrangler can't list objects, so the Worker does the move: the old bucket is bound as `MEDIA_OLD`, reads fall back to it and copy over, and the cron copies 100 objects a night until done (runbook). Uploads go straight to the new bucket. The copy finished the first night; the fallback, `moveMedia` and the `MEDIA_OLD` bindings were removed on 16 Nov.
- **17 Nov — second speed pass** (user: "are there other things making the site slow?", then "do 1-4"). Measured on a local copy with the e2e data and Drizzle's query log: pages are 37–56 KB of HTML, assets are cached for a year, and client-side navigation skips the layout.
  - **Reactions and comments are optimistic.** A tapped reaction changes the pill and count at once; a new comment shows at once, faded, and the field clears. The save and the page refresh (which announces level-ups) run in the background. A failed reaction goes back with the toast; a failed comment leaves the list and its text returns to the field.
  - **Fewer steps per page.** `commentsFor` with `latest` is one query (the window function is a subquery), and `interactionsFor` reads the viewer's reactions on the parents and all their comments in parallel with the comments (`myReactionsWithComments`). `bfStatus` is one round (both people with their best friends' names, beside the pair facts). Feed: about 5 sequential steps to 3; profile: about 7 to 3.
  - **Not done, on purpose:** `bundleStrategy: "single"` (production is HTTP/2 and the HTML already preloads every module; one bundle is ~206 KB gzip against ~50 KB a page, and every deploy would replace all of it), and anything for cold starts (27–57 ms startup; the only per-isolate cost is the session lookup, and skipping it would mean trusting a signed cookie over the sessions table).
  - The profile and reveal e2e tests still expected the birthday person's full name in the banners (changed to the first name on 12 Nov); updated.
- **12 Nov — phone UX review → a two-phase phone plan** (user: "do a ux review of the site, especially focus on mobile flows … be ambitious", then "plan out how to tackle all of this"). The review (a private Artifact: [Fredahead Phone Review](https://claude.ai/artifact/3ZKZ83BTmLNco7vgkvaLKD)) walked a seeded local copy at 390 × 664 in Chromium with an iPhone user agent. Its one false positive: fields measured 14px, but OPUI rc.3's `compat/text-field.css` already lifts them to 16px on real iOS (`@supports (-webkit-touch-callout: none)`), so there's no zoom on focus. The user's rule for the follow-up: **anything that should go upstream to OPUI goes in ui#443, with no workaround in Fredahead, and is done in a second phase after everything else.** See [Phone plan](#phone-plan-12-nov-review).

## Phone plan (12 Nov review)

The phone layout today is the desktop layout in one column: the first screen is mostly chrome (the first feed item starts 550px down a 664px screen), the main actions sit along the top edge, and a floating 📣 covers content. The plan makes phones the primary target.

**The rule** (user, 12 Nov):

- **Phase 1** is app work built from OPUI as it is now (rc.3): its components, their documented inputs (`--_block-size`, `variant`, …) and app markup around them, the way the App shell block's sidebar already is. No overriding a component's outputs or internals, no token patches for an OPUI bug, no app-side stand-in for something OPUI should own.
- **Phase 2** is everything that needs OPUI to change. Each item is logged in [`docs/opui-log.md`](opui-log.md) (indexed in ui#443) when it's found (including new ones found while building phase 1), fixed upstream (or in `src/lib/opui-next/` in upstream shape and sent as a PR), then adopted here. Until then Fredahead lives with it.
- Copy follows `docs/voice.md`. Each step ships on its own (a push to `main` deploys): `pnpm check`, `pnpm test`, `pnpm test:e2e` (the `phone` project, and `iphone` in CI), axe in light and dark, and before/after screenshots at 390 × 664. Steps marked 📱 also need a pass on a real iPhone (safe areas, keyboard, install, push).

### Phase 1: the app

Order: 1 is quick wins, 2 is the shell the rest builds on (it removes the floating button and adds the ＋ and the sheets), then 3–7 in any order, 8 last.

1. **Quick fixes** (small)
   - Page-heading highlighter breaks when a heading wraps (`app.css:137` paints the block; `box-decoration-break` only works on inline boxes): put the highlight on an inline `<span>` inside each highlighted heading.
   - Initials split emoji ("Fredagsgänget 🍕" → "F�"), copied in `UserAvatar`, `AppShell`, `Composer` and `Spotlight`: one `initials(name)` in `domain/names.ts` using `Intl.Segmenter`, skipping non-letters, with unit tests (emoji, "Åsa Öberg", decomposed accents, one word).
   - `<meta name="theme-color">` from the server, per site style and scheme (`media="(prefers-color-scheme: dark)"`), from the same colors as `--fh-header`.
   - "Logga in med telefonen" / "Godkänn den här datorn" on a phone: device-aware copy on `/login` and `/link` ("Ny telefon? Godkänn den här från en enhet där du redan är inne").
2. **Shell: bottom tab bar and the "Du" sheet** (medium, 📱)
   - Under 40rem: a bottom bar Hem · Medlemmar · ＋ · Snack · Notiser with unread Badges and `aria-current`; the hamburger drawer goes on phones (it repeated Notiser and Meddelanden and hid the rest). The sidebar stays on wide screens.
   - Phone header: logo, 📣 with the new-shouts dot (opens the Megafonen sheet), avatar. The floating 📣 button goes. The LAJV! ticker shows only on Hem and opens Megafonen when tapped.
   - The avatar opens a "Du" sheet (Drawer `block-end`): your face, name and level; Min profil, Stil & tema, Inloggning, Aviseringar, Ditt konto, Topplista, Bjud in (Admin for admins); Mörkt läge as a Switch; Svenska/English as a ToggleGroup; Logga ut always visible. Wide screens keep the account Menu.
   - `viewport-fit=cover`, with safe-area padding on the header (top) and the bar (bottom).
   - Tests: `mobile.spec.ts` moves from the menu drawer to the tab bar and the Du sheet; no sideways scrolling; axe on the phone project.
3. **Feed first** (medium)
   - The composer becomes a one-line pill (your face, "Vad händer, Anna?", 📷 and 📊 visible, not behind ＋) that opens a full-height compose sheet (Drawer `block-end` with `--_block-size`). The ＋ tab opens the same sheet from any page. Without JavaScript the pill links to the full form.
   - Polls in the sheet: the text field is the question (its label says so in poll mode); two options to start, "Lägg till alternativ" up to six.
   - "I rampljuset" becomes a row of round faces with mood badges (about 80px instead of 127px).
   - Comments: the field hides behind a "💬 N" button next to the reactions, which reveals and focuses it; the two latest comments still show. Without JavaScript it links to the post page. A comment's "Ta bort" moves into a "…" Menu.
   - Group repeated feed events (level-ups to the same level, several wall posts on one wall, close in time): "Anna, Jonas, Sara å 2 till klättrade till nivå 2 🎉". Grouping in `domain/feed.ts`, unit-tested.
4. **Profiles: wall first** (medium)
   - On phones: hero, a one-line facts row (level, birthday, "Ni är polare"), then the actions, then Tabs Väggen · Vänner · Besökare · Om (with panels), Väggen first. The wall composer is a pill until tapped.
   - A visitor's actions: "✍️ Klottra på väggen" (primary, opens the wall composer with the keyboard up), 💬, and ··· for friend, bästis and unfriend in a sheet. The bästis warning moves into that confirmation.
   - Your own profile: the status line is tappable ("Vad pysslar du med? ✏️") and opens a sheet with the 12 moods as a ToggleGroup and the status field. That replaces the always-open status form, and with it the truncated mood Select.
   - Editing your profile: a full-height sheet with a sticky Spara footer. `?edit=1` stays as the no-JavaScript page.
5. **Chat** (medium, 📱)
   - On phones, hide the site header in a thread (the chat head has the back arrow).
   - The thread's height follows `visualViewport` (a custom property set on resize), and the viewport meta gets `interactive-widget=resizes-content`, so the keyboard doesn't push the chat head off screen. Check on a real iPhone.
   - Long-press a bubble (right-click or a ··· for mouse and keyboard; `client/long-press.ts` already exists) for a sheet with the reactions and Kopiera / Ta bort, instead of a react button and "Ta bort" under every bubble.
   - Group avatars become an AvatarGroup of two members' faces. The people pickers (new group, add people) get faces, with the picked people as Chips above the search.
   - Group details drawer: sections, "Lämna gruppen" last in red.
   - Backlog (needs schema): "Svara", quoting a message.
6. **First run, home screen, notifications** (medium, 📱)
   - "Fixa ditt krypin!" card at the top of a new member's feed: profilbild, presentation, adda 3 polare (the inviter first), klottra på någons vägg, lägg Fredahead på hemskärmen, slå på pling. Each step is one tap; done steps are worked out from data (and `display-mode: standalone` / the push state in the browser). Dismissible, and gone when done.
   - Home screen: on iPhone, a card with the steps (Dela → Lägg till på hemskärmen) and a small illustration; on Android, an Installera button from `beforeinstallprompt`. In the installed app, ask for notifications right away (iOS only allows push there).
   - Invite page: the inviter's face and an AvatarGroup of members ("7 Fredaheadare är redan här"), the passkey text cut to a line plus a "Vad är en passkey?" disclosure so the button is above the fold, and the profile address shown live under the username.
   - Empty states that lead somewhere: 0 vänner → Hitta polare; an empty inbox → "Säg tjena till {inviter}"; your own empty wall → share your profile.
   - Landing and login: language as a small toggle, not a third button; a line for people without a link ("Fått en inbjudan? Öppna länken du fick"); a tighter login form.
7. **Lists and settings** (small to medium)
   - Notiser: "Ja, gärna!" / "Nej tack" right in friend and bästis request rows; Idag / Igår / Tidigare dividers. On phones the Notiser tab goes to the page (no popover).
   - Medlemmar: search, a "Fyller år snart 🎂" row, the level as a small badge, Bjud in at the top.
   - Topplista on phones: a podium for the top three, then rows (face, name, level, points), and a sticky "Du" row.
   - Bjud in: "Dela" is the filled button on touch screens, Kopiera second; the intro at body size.
   - Stil & tema: the site style applies on tap; a small preview of your profile header stays pinned while you pick color, font and feel; one sticky Spara.
8. **Delight** (small each)
   - `navigator.setAppBadge(unread)` in the installed app, from the pulse.
   - Knuff (MSN's nudge) in chats: shakes the other screen (not with reduced motion), vibrates on Android, rate-limited.
   - Pull to refresh in the installed iPhone app (it has none), with Fredde spinning.
   - Level-up confetti the first time you see "Du nådde nivå 3", reusing the reveal's CSS.
   - Manifest `shortcuts` (Posta, Meddelanden, Megafonen) and `share_target` (Android: photos from the gallery into a new post).

### Phase 1 as built (12 Nov)

All eight steps are on `main`. Where the build differs from the list above:

- **Breakpoint**: the tab bar shows below 56rem, not 40rem. Between the two the sidebar left too little room for the feed.
- **Safe areas**: `viewport-fit` stays `auto`. OPUI has no safe-area support yet (ui#443, phase 2), and this phase adds no app-side padding hacks.
- **Send buttons**: the post composer's 📷 and 📊, and the send button of chats, the messages popover and comments, sit inside the field (Textarea's `end` part), with the field named by `aria-label` until OPUI lets a named field hold buttons (ui#443).
- **Composer**: an inline one-line composer that unfolds (pure CSS: it opens when there's text, photos, a poll or an error, so it also works without JavaScript) instead of a compose sheet. ＋ jumps to it (`/#fh-compose`) and focuses it; on other pages it goes home first. Polls keep today's form.
- **Profiles**: Vänner and Besökare as compact panels side by side instead of Tabs, with the wall right under the actions. Editing stays inline (`?edit=1`) with a sticky Spara.
- **Chat**: the long-press sheet has Kopiera and Ta bort; reactions stay on the bubble (OPUI's Reactions always renders its add button, ui#443). The pickers got faces; Chips for the picked people were left out. "Lämna gruppen" was already last and red.
- **Krypin card**: lists only the next three steps, so it doesn't push the feed off the first screen.
- **Notiser**: the tab already went to the page. Requests are answered through the profile's own form actions, so without JavaScript you land on the profile.
- **Topplista**: a List instead of a Table (rows read better on a phone). Your row sticks above the tab bar until you scroll to it.
- **Stil & tema**: the site style saves on tap (the Byt stil button is only for no JavaScript); the profile preview sticks under the header.
- **Delight**:
  - The app badge follows the pulse while the app is open, and each push sets it too (the summary now carries the count).
  - Knuff is for 1:1 chats only. It's felt on the other side's next thread refresh (about 6 s), at most once per Knuff and only within a minute; one per 30 s per side. It leaves a line in the thread for both sides (its own table, `pm_knuffs`), but it isn't a message: it doesn't count as unread, become the inbox preview, push or get deleted.
  - Pull to refresh runs in any installed app on a touch screen (Android's has none either), never from inside a scrolled box, a sheet or a menu.
  - The level-up confetti plays the first time the home feed shows your own level-up from the last week, once per device.
  - Shortcuts: Posta nåt, Snack, Megafonen. The share target works through the service worker (photos wait in a cache of their own until the composer takes them). Without the worker, `/share` keeps only the words, and SvelteKit's cross-site form check may refuse that POST anyway.
- **Still needs a real iPhone**: safe areas, the keyboard in a chat, installing, push.

### Phase 2: OPUI first, then Fredahead

Each is an entry in [`docs/opui-log.md`](opui-log.md). Fix or build it upstream (or in `src/lib/opui-next/` in upstream shape, with its PR), release, then adopt it here. Phase 2 can also take on the older open entries in ui#443.

1. **brutalist ties `--ui-radius-x-small` to `--ui-radius`**, so with Fredahead's 14px radius checkboxes are circles and read as radio buttons (new group, add people, the account deletion box). No token override in Fredahead meanwhile.
2. **Drawer: swipe down to close, with a grab handle**, for `block-end` sheets. Phase 1 adds several sheets; they get it when OPUI does.
3. **Photo viewer**: Carousel always crops (`object-fit: cover` with an aspect ratio) and Dialog has no full-screen variant. Upstream: a contain fit for Carousel and a full-screen Dialog (or a Lightbox block). Then Fredahead's swipeable full-screen viewer for a post's photos, with `/photos/<id>` kept as the fallback and share link.
4. **FileUpload: a compact touch layout** (opui-next, PR #433): a row of square thumbnails with ✕ and an add tile; no drop zone (no drag and drop on phones) and no filenames (IMG_4821). Then the compose sheet's photo picker uses it.
5. **Reactions: a quick reaction** (opui-next, PR #422): tap for 👍, hold for the picker. Liking takes two taps today. Then double-tap a photo for ❤️.
6. **Meter**: grouped results instead of Progress. The poll side is done (12 Nov): one bar per option with the faces of the friends who picked it, and "Vem röstade vad?" opens a sheet with everyone's names under their pick and the friends/rest split. Its bars are app CSS until a Meter replaces them.
7. **Message: hide an incoming author visually** (1:1 chats), as OPUI already does for outgoing bubbles. Then 1:1 threads drop the repeated name.
8. **Menu**: in brutalist the current row is a solid primary fill that reads as pressed (the account menu's "Svenska"); and a long Menu on a phone could present as a sheet.
9. **Avatar: grapheme-safe initials from a name**, part of the `label` prop suggestion. Then `UserAvatar` drops phase 1's helper.
10. **Docs blocks from what phase 1 builds**: an App shell phone variant (bottom bar, safe areas, a raised center action), the Chat block's keyboard handling, and long-press message actions on touch.

#### Phase 2 decisions (12 Nov, after phase 1)

- **Where the work goes**: fixes to existing OPUI components (CSS, docs) are PRs straight against the 6.0 branch (`feat/new-components-and-fixes`) in `felix-bohlin/ui`, following its own rules (CHANGELOG, What's new, tests). New parts and components (Lightbox, Meter, compact FileUpload) are built in `opui-next` first, as before. Fredahead adopts each fix when the next rc ships.
- **Order and PRs**:
  1. Quick wins, one PR ([felix-bohlin/ui#449](https://github.com/felix-bohlin/ui/pull/449), merged 17 Nov): brutalist checkbox radius, Toaster block and inline insets (toasts back at the bottom on phones), horizontal Textarea dropped from ControlGroup, List `as="ol"`. The spinner skipping skeleton regions went to the Skeleton plan PR ([felix-bohlin/ui#439](https://github.com/felix-bohlin/ui/pull/439), 17 Nov), since `.ui-skeleton` isn't in 6.0.
  2. Safe-area tokens, its own PR ([felix-bohlin/ui#450](https://github.com/felix-bohlin/ui/pull/450), merged 17 Nov): `--ui-safe-area-inset-*` from `env()`, Drawer padding and Toaster insets. Unblocks `viewport-fit=cover`; once it ships, Fredahead's tab bar and header read the tokens instead of `env()`.
  3. Field structure, its own PR ([felix-bohlin/ui#451](https://github.com/felix-bohlin/ui/pull/451), with OneTimeCode too and a send-button example): always `<label for>` with a `<div>` root, so `start`/`end` can hold buttons. The name is the label alone; `start`/`end` are never merged into it but read as the description after it, which works in any language and word order. No new built-in strings. Then Fredahead's fields get their `label` back.
  4. The bigger features (Drawer swipe, photo viewer, compact FileUpload, Reactions split button, Meter, Messages `direct`), one PR each, each design decided with a prototype when it comes up.
     Decided on 17 Nov with a [prototype](https://claude.ai/artifact/RtcScPKYFJusMWt1FDSzmy) (three variants each, one picked per feature; the decisions are on each feature's OPUI log entry): sheets are swiped from the handle and title row only; a dark full-screen photo viewer; compact FileUpload as one thumbnail row with the add tile first; a 👍 pill that's always there instead of a split button; poll rows that are their own bars; `direct` chats without names or avatars. Drawer swipe goes first, since the photo viewer closes the same way.
     Done 17 Nov: Drawer swipe ([felix-bohlin/ui#455](https://github.com/felix-bohlin/ui/pull/455)) and MessageList `direct` ([felix-bohlin/ui#456](https://github.com/felix-bohlin/ui/pull/456)) are merged into OPUI 6.0, and Carousel `--_media-fit` ([felix-bohlin/ui#459](https://github.com/felix-bohlin/ui/pull/459)) followed on 18 Nov. The one-tap 👍, the compact FileUpload row, the Meter poll rows and the Lightbox photo viewer are built in opui-next and used in Fredahead; their notes are on ui#422 and ui#433 and in the OPUI log.
     On rc.5 since 18 Nov (user: "move fa to rc5 and drop the workarounds"): the Lightbox uses the Drawer's swipe and `--_media-fit`, and 1:1 threads take `direct`. rc.4 and rc.5 also renamed `Messages` to `MessageList` and ListItem's `type` to `choice`, made the Drawer and Dialog close button opt-in (`closeButton`), and dropped `autocomplete` from OneTimeCode. This session's merge took the rest: the composer and the other fields with a send button are named by a hidden `label`, toasts are back at the bottom on phones, the leaderboard is `<List as="ol">`, `viewport-fit=cover` pads by the safe-area tokens, and the account menu's submit rows are ListItems. The log's Resolved entries say what each changed here.
- **Fredahead follow-ups done first**: a phone checklist page (results saved for Claude to read), send buttons inside chat and comment fields, and the Knuff line.

## Decisions (from the grilling session)

### Product

- **Seeded surprise:**
  - Friends get invites first and fill the birthday person's (BP) wall.
  - BP's profile is **pre-created by the admin** (name, avatar) so friends can write on the wall.
  - Until the reveal, invite screens say "Don't invite <BP>! 🤫".
  - On 3 Dec, BP gets a **printed card** (a printable page we build) whose QR opens a claim link: create a passkey → confetti "Grattis!" splash → their wall.
  - BP becomes **co-admin** with a permanent crown. A site-wide birthday banner shows that day.
- **Releases:**
  - **Seed (~22 Nov):** invites, passkey auth + helpers, profiles + walls, timeline, photos/albums, comments, reactions, theme, sv/en, BP pre-creation, notifications.
  - **By 3 Dec:** everything else (status, visitor log, shoutbox, friends + best friends, points & leaderboard, @mentions, PMs, polls, profile theming, reveal/claim, birthdays).
  - The BP sees the full site on the day.
- **Seeding mode (seed release → reveal):** a banner on every page ("Shh! Fredahead opens for <BP> on 3 Dec. Write on their wall, add photos, invite friends (not <BP>!)") plus a shared progress meter (wall posts / photos). It disappears on reveal.
- **Access:**
  - **Anyone can create invite links, anytime.** Links are single-use with a **14-day expiry** and no count limit. The profile shows "Invited by <name>".
  - No public signup. Members-only, `noindex`, mobile-first, installable PWA manifest (no push).
- **Language:** sv + en with a switcher. Default is the browser language if it's sv or en, else sv. The choice is saved on the account, with a cookie before login.
- **Look:** OPUI components used as they are, themed hard via tokens toward a 2000s-community feel.
  - **I draft `theme.css`** in `@layer theme.custom`, starting from OPUI's `themes/brutalist.css` (hard borders and shadows). The user art-directs.

### Features

- **Profile:**
  - avatar, display name, username slug, plain-text "presentation", status/mood line, optional birthday (day + month)
  - **wall** (others post here; replaces the guestbook)
  - friends list + count, best friend, level/title
  - **visitor log: last 10 unique visitors, visible to everyone**, own visits excluded
  - **profile theming**
- **Profile theming:** source color (`--ui-palette-source`), light/dark/auto, a heading font from a curated list, and a "vibe" preset (soft / brutalist / glossy → radius, borders, shadows). Scoped to the profile (`.ui-palette` + knobs).
- **Shared home timeline:**
  - Your own posts appear there. Wall posts stay on the wall and appear only as a compact event ("Anna wrote on Erik's wall").
  - One feed: posts as cards, events as compact rows between them, OPUI Tabs filter (All / Posts / Events).
  - Events: new member, now friends, best-friend changes (meme card), status change, wall post, level up, birthdays, polls.
- **Posts:** plain text plus extras (line breaks, auto-links, @mentions, emoji), up to about 6 photos, or **poll mode** (question, 2–6 options, single choice, optional end time, results after voting). Polls are timeline posts only.
- **Comments:** flat, on posts, wall posts and photos.
- **Reactions:**
  - Slack-style (PR #422 model): several per person, a count per emoji, 👍 is the one-tap "like", a + button opens a horizontal Menu.
  - Set: 👍 ❤️ 😂 😮 😢 🎉 🎂 🔥 🍑 🍆.
  - On posts, wall posts, comments, photos and PM messages.
  - A "who reacted" page (`/s/<id>/reactions`; planned as a popover).
- **@mentions:** custom autocomplete (OPUI gap) in posts, wall posts, comments and the shoutbox.
- **Shoutbox:** global. Desktop side column / mobile OPUI Drawer from a floating button. Latest 200 shown. Polls about every 10 s while open.
- **PMs:** 1:1 only. OPUI Message bubbles + Inbox block, unread badge, "seen" marker, polling.
- **Photos:**
  - Only in posts (up to six). Albums were removed on 11 Nov (see the decision log). Images only.
  - Resized and compressed in the browser (WebP, about 2048 px plus a thumbnail), stored in R2.
- **Friends:** mutual requests, for fun (counts, "now friends" events). No content gating. Anyone can write on any wall.
- **Best friend** (one, mutual, exclusive, must already be friends):
  - Requesting warns you if you'd drop your current best friend. If the recipient has one, they're told "accepting ends your best friendship with C".
  - On accept: the exes get 💔 notifications, and the timeline posts a generated card in the "Friendship ended with Mudasir" meme format: "Friendship ended with C. Now A is my best friend." (avatars shaking hands, ex crossed out), one per side that dropped someone.
  - Pairing again with an ex posts a "Friendship regained" card. A solo breakup posts "Friendship ended with C."
- **Points & levels:**
  - A data-driven engine with **one config file the user fills in** (actions → points, thresholds → sv/en titles). It ships with placeholders.
  - Level shown on profile and avatar, plus a **leaderboard** page.
- **Birthdays:** yearly for all members. Temporary crown, home banner, "write on their wall" event. The BP keeps a permanent crown.
- **Notifications:** in-app only (polling badge + list). Triggers: wall post, comment, reaction (one notification per item that updates itself and returns to unread: "Anna, Erik and 3 others reacted 🎂"), mention, friend and best-friend requests, being dropped as best friend 💔, PM, birthdays.
- **Moderation:** edit or delete your own content anytime ("edited" marker). Wall owners can delete posts on their wall. Admins can delete anything. A deleted account's content shows as "Former member". No report queue.
- **Removed:** forum (the user changed their mind), diary.

### Auth

- **Passkeys** (WebAuthn) as the main login, created during invite redemption. Cheap on CPU, so it fits the Workers free plan's 10 ms CPU.
- **"Phone approves computer":** the computer shows a short code + QR, the logged-in phone approves, then it offers to save a passkey on the computer.
- **Admin one-time login links** (sent over SMS/WhatsApp) for recovery. **Year-long rolling sessions.** Plain-language sv/en copy.
- No passwords, no email provider.

### Stack and ops

- **SvelteKit (Svelte 5)** + `@sveltejs/adapter-cloudflare`, on **Cloudflare Workers + D1 + R2**.
- Domain **fredahead.party** (bought at a .se registrar, nameservers moved to Cloudflare).
- **`opui-css@6.0.0-rc.2` pinned exactly.** The user publishes rc.2 to `next` first.
  - OPUI only, no other UI/CSS library. Gaps are built from Open Props tokens in the OPUI style.
  - **Friction log** in [`docs/opui-log.md`](opui-log.md), kept up to date and indexed in [felix-bohlin/ui#443](https://github.com/felix-bohlin/ui/issues/443).
- **Reactions upstream:**
  - Prototype in fredahead from PR #422's `elements/reactions.js`, adding progressive-enhancement `<form>` + `aria-pressed` buttons, a pending state, standalone styling, who-reacted, and Svelte types.
  - **In parallel**, port the improvements to felix-bohlin/ui as a **new branch + PR from the v6 head that supersedes #422**:
    - re-apply the Menu orientation, Message actions slot and Reactions in `.astro`, then `pnpm build-components`;
    - add the hand-written React wrapper to the ledger;
    - oxfmt; the CHANGELOG entry goes under "6.0.0 - Unreleased" (felix-bohlin/ui's changelog test allows no other unreleased section);
    - pass test:apps.
  - Needs push access to felix-bohlin/ui added to the session.
- **Other upstream contributions** (OPUI gap components built in fredahead):
  - **One PR per component** on felix-bohlin/ui, each on its own branch from the v6 head.
  - Each PR is **full upstream-ready**: `.astro` source, `pnpm build-components` (Svelte/Vue/React), generated examples, a docs page, Playwright + parity tests, oxfmt, a CHANGELOG entry under "6.0.0 - Unreleased". The PR description names fredahead as the real-world use case.
  - Candidates, all on OPUI's planned list in issue #441:
    - **Skeleton**
    - **Empty state**
    - **Pagination / Load more** (cursor-based, plain-link fallback without JS)
    - **Combobox** (generic, with @mention as a docs example)
    - **File upload / photo picker** (previews, progress, a hook for resizing before upload)
  - RelativeTime is excluded, because OPUI's TODO says it isn't planned.
  - To make porting a copy, these are built in fredahead under `src/lib/opui-next/` in upstream shape: a Svelte component plus CSS in OPUI's layers and `--_*` input conventions.
  - **Timing:** open each PR once its fredahead version has settled, timeboxed, with a **25 Nov cutoff**. Anything not ready by then waits until after 3 Dec.
  - Realistically before the cutoff: Skeleton, Empty state, Pagination, File upload (built 15–19 Nov). Combobox can't make it, because the @mention autocomplete is built on 26 Nov, so its PR comes **after the birthday**.
- **Quality:** Vitest on the domain logic (best-friend state machine, points, permissions, invites, auth/session, device link). Playwright smoke e2e for the main flows. Weekly D1 export → R2, on top of D1 Time Travel (moved from a Cron Trigger to a GitHub Actions `wrangler d1 export` with a restore drill on Day 21).
- **Deploys:** PRs into `main` → GitHub Actions (Node 26) deploys production. Every PR gets a Worker Preview with its own D1/R2.

## Known OPUI facts that shape the build

- `engines.node >= 26.10`. With pnpm that's a warning, not an error, and Fredahead builds and tests on the sandbox's Node 22; dev and CI use Node 26 anyway, to match.
- The Astro build uses `AsyncLocalStorage`; we use the Svelte package. Workers still need `nodejs_compat` for some deps.
- Vite 8 rewrites `light-dark()`, so `.ui-light`/`.ui-dark`/`--ui-color-scheme` per section need `build.cssTarget: ["chrome123","edge123","firefox120","safari17.5"]`. This is critical for profile theming.
- Nuxt/SvelteKit setup: `@import "opui-css/css/imports.css"`. Svelte components from `opui-css/svelte` (Svelte ≥ 5.57).
- Missing in OPUI (build ourselves, log as friction): skeleton, pagination/infinite load, empty state, file upload UI, combobox/@mention, relative time, icons (bring inline SVG), Menu arrow-key nav.
- Pieces to use: Avatar/AvatarGroup + Badge, Card (`as="article"`, media, `.ui-card-link`), Textarea (characterCount), Message, Tabs, Menu, Dialog, Drawer, Toast, Chip, List, Carousel, Timeline, Tooltip/Anchor (hover cards), One-time code (device-link code entry), blocks (Chat, Inbox, Notifications, App shell, User directory, Sign in/up, Account settings).

## Prerequisites the user must do

1. Tag and publish `opui-css@6.0.0-rc.2` to `next`.
2. Buy `fredahead.party` and point it at Cloudflare.
3. Create a Cloudflare account and an API token, and add GitHub secrets (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`).
4. Add push access to `felix-bohlin/ui` to the session when the Reactions port starts.
5. Fill in the points config.
6. ~~Give the BP's name~~ (Fredrik Berg Anker, 10 Nov) and a profile picture (upload it on `/admin/bp`).
7. Art-direct the theme draft.

## Architecture

### Facts verified 10 Nov

- **opui-css on npm:** `next` = 6.0.0-rc.1, so rc.2 is unpublished. rc.2 (PR #400) has no Menu `orientation`, no Message `actions` slot and no Reactions, so fredahead backports them in `src/lib/opui-next/`, laid out like upstream.
- **SvelteKit 3.2:** config lives in `sveltekit({...})` inside `vite.config.ts`; `svelte.config.js` is gone. Copy `opui:tests/apps/sveltekit/vite.config.ts`.
- **adapter-cloudflare 8:** the worker exports only `fetch`, so cron is a separate small Worker in `workers/cron`.
- **Libraries:** `@simplewebauthn/server` 14 (WebCrypto, no `node:` imports), Paraglide 3 (needs `nodejs_compat`), drizzle-orm 0.45 + drizzle-kit 0.31 (not 1.0 rc), Vitest 5 _without_ the workers pool (it only supports Vitest 4). Integration tests use `getPlatformProxy` (Miniflare).
- **Node:** 26.13 via `/opt/nvm`.
- **D1 free plan:** every index entry counts as a row written, so keep indexes minimal.

### Layout (dependency rule: routes → services → domain + repos)

```
vite.config.ts            paraglide + sveltekit({adapter, csp}) + build.cssTarget
wrangler.jsonc            app Worker: nodejs_compat, D1 "DB", R2 "MEDIA", previews block (own D1/R2), env.dev (local)
workers/cron/             daily cron Worker (birthdays, sweeps), weekly stats reconcile + D1 export → R2 "BACKUPS"
drizzle/                  0000_init.sql, 0001_triggers.sql (custom)
messages/{sv,en}.json     project.inlang (baseLocale sv)
docs/runbook.md           (friction log lives in docs/opui-log.md)
src/lib/domain/           PURE TS (clock/RNG injected), unit-tested: ids, tokens, sessions, invites, admin-links,
                          device-link, permissions, friends, best-friends, points, reactions (emoji catalog),
                          text (linebreak/autolink/@mention tokenizer, no {@html}), feed, notifications,
                          birthdays (Europe/Stockholm, Feb 29), profile-theme, polls, pulse, validation (valibot)
src/lib/config/points.ts  THE file the user fills in (`satisfies PointsConfig`, validated by a test)
src/lib/server/           db/schema.ts, repos/*, services/* (read → pure domain fn → ONE db.batch()),
                          auth/ (webauthn, HMAC signed cookies, sessions), media/ (R2), actions.ts (PE respond helper)
src/lib/client/           pulse.svelte.ts (single poll loop), image-resize(.worker).ts, webauthn.ts, polyfills.ts
src/lib/opui-next/        upstream-shaped backports: elements/reactions.js, components/Reactions/*, css/{reactions,
                          menu-horizontal,message-actions}.css; copied to felix-bohlin/ui for the port
src/lib/components/       app components from OPUI + gaps/ (Skeleton, EmptyState, RelativeTime, LoadMore, Icon)
src/lib/styles/           theme.css (@layer theme.custom, from brutalist + vibes), fonts.css
```

D1 has no interactive transactions. Every write is: read, compute effects, then one `db.batch()`. Preconditions are guarded by an `assert()` row trick (a `batch_guard` table with `CHECK(ok=1)`) plus unique indexes, with one retry. Ids are app-generated and time-ordered integers, which double as cursors.

### Schema (Drizzle/SQLite, highlights)

- **Polymorphic targets via `subjects`** (id, kind post|comment|photo|message, owner_id, reaction_counts JSON, comment_count).
  - posts, comments, photos and pm_messages share their PK with `subjects` (FK + CASCADE).
  - reactions, comments, notifications and activities point at `subject_id`.
  - This gives real cascades for "admins delete anything" and account deletion.
- **Identity:**
  - `users`: role, status placeholder|active|deleted, is_birthday_person, claim_token_hash, birthday day/month, locale, profile_theme JSON, status_text, best_friend_id. **UNIQUE(best_friend_id) WHERE NOT NULL**, so exclusivity is a DB guarantee.
  - `user_stats`: trigger-maintained counters that feed points.
  - `credentials`, `sessions` (sha256 of token), `device_links`, `admin_login_links`.
  - `invites` (token hash, inviter, **14-day expiry**, used_by).
  - `app_settings` (pulse minimum, maintenance banner).
- **Social:** `friendships` (low/high pair), `friend_requests`, `bf_requests` (one outgoing per user), `bf_history` (to detect "regained"), `profile_visits` (PK profile+visitor, throttled upsert).
- **Content:** `posts` (wall_owner_id nullable, kind text|poll), `poll_options`/`poll_votes`, `photos` (R2 key, state unattached|ready), `post_photos`, `comments`, `reactions` PK(subject,user,emoji) with the 10 emoji ids in a CHECK, `pm_conversations` (read pointers on the row), `pm_messages`, `shouts`, `activities` (kind, feed_class post|event, coalesce_key), `notifications` (UNIQUE(recipient, group_key) for grouping), `r2_trash`.
- **Points:** derived from `user_stats` + config at read time. No ledger, so filling in the config later applies to all past activity at once.
- **Triggers:** subject cleanup, reaction_counts, counters, R2 trash.

### Routes (all members-only except auth/token routes; token GETs have no side effects because of link previews)

- **Auth/token routes:** `/login` (conditional UI + button), `/link` (computer side of the device link), `/invite/[token]`, `/claim/[token]`, `/l/[token]` (admin login link), `/media/[...key]` (session-checked R2, immutable private cache).
- **APIs:** `/api/auth/passkey/{options,register,login}`, `/api/device-link{,/status,/claim}`, `/api/pulse`, `/api/media` (upload), `/api/feed`, `/api/reactions/[subject]` (who reacted).
- **`(app)`:**
  - `/` feed with `?tab=all|posts|events&before=`, `/welcome`, `/reveal`, `/approve[/code]`
  - `/s/[id]` (subject permalink + react/comment/edit/delete actions), `/p/[id]`
  - `/u/[username]` (wall, visitor log, friend/best-friend/status actions), `/u/[username]/friends`, `/photos/[id]`
  - `/notifications`, `/messages[/username]`, `/members`, `/leaderboard`, `/invites`
  - `/settings/{,language,theme,security}`
  - `/admin/{login-links,bp,bp/card (printable QR card),members/[id],settings}`

### Key flows

- **Passkeys:**
  - The challenge lives in an HMAC-signed `__Host-` cookie, so there are zero D1 writes before login.
  - Invite or claim registration ends in one batch: assert token → user + credential + invite used + session + `joined` activity + inviter notification.
  - Login: `autocomplete="username webauthn"` conditional UI, plus a button. Fallback links go to `/link` and to "ask admin for a link".
  - Sessions: a 365-day cookie, extended only when fewer than 335 days remain.
  - **rpID = fredahead.party from the very first real passkey, so nobody is invited before prod runs on the domain.**
- **Phone approves computer:**
  - The computer creates a link (6-char code from an unambiguous alphabet, 5-minute TTL), keeps the poll secret in a cookie, shows the code and a QR, and polls every 2.5 s.
  - The logged-in phone opens `/approve/[code]`, sees device, city and time, and approves.
  - The computer claims the session only with the matching poll secret, then is offered "save a passkey here".
  - Creating links is rate-limited.
- **Best friend:** a pure state machine (`request`, `accept`, `decline`, `cancel`, `end`, `unfriend`).
  - On accept, each side with an ex gets `endPair` + a 💔 notification, then `pair`, both outgoing requests are cleared, and the activities are written.
  - Activities: a meme card per side that dropped someone (flagged `regained` if in history); `bf_regained` if nobody was dropped but the pair is in history; otherwise a compact `bf_new` row.
  - The ex rows are set to NULL before the new pair, because of the unique index.
  - Meme card: an HTML/CSS component (avatars, handshake SVG, red cross over the ex). Nothing is generated on the server.
- **Images:**
  - In the browser: a Web Worker draws onto an OffscreenCanvas and outputs WebP (2048 px q0.82 + 480 px thumbnail; avatar 512/128). If WebP encoding isn't supported (some Safari builds), it lazily loads `@jsquash/webp`. EXIF is stripped.
  - On the server: `POST /api/media` checks size limits and WebP magic bytes, then puts both files in R2. No processing.
  - If multipart parsing proves too slow, fall back to raw PUTs, then presigned R2.
- **Reactions (prototype in `opui-next`):**
  - `<form method=post action="/s/{id}?/react">` with `aria-pressed` submit buttons. `name=add|remove`, `value=emoji` make it idempotent.
  - A + button opens a horizontal Menu of submit items, and a "who reacted" link goes to a page.
  - The element (from PR #422) sets the pending state on the submitter, ignores repeat clicks, closes the popover and announces the result.
  - `respond()` returns data to `use:enhance`, or a 303 back without JS. Updates wait for the server; nothing is optimistic.
- **Profile theming:**
  - `ThemeScope` on the profile `<main>`: `.ui-palette` + `fh-vibe-*` + optional `.ui-light`/`.ui-dark` + inline `--ui-palette-source` / `--ui-font-heading`.
  - The values are validated, and the fonts come from a curated self-hosted list.
  - **`build.cssTarget` is required, and an e2e test against the built Worker guards it.**
- **Feed:**
  - Everything shown is a row in `activities`: a timeline post is `feed_class=post`, while wall posts and the rest are events.
  - Cursor `id < before`, 16 per page; posts, photos, polls, my reactions and the latest 2 comments are loaded in one batch. "Photos added" rows coalesce per hour.
  - Tabs: OPUI radio Tabs + `goto('?tab=')`. They have no link mode, which goes in the friction log.
  - Pulse `feedHead` drives a "N new posts" pill.

### Budgets (Workers free: 100k req/day, 10 ms CPU; D1 100k writes/day, 5M reads/day)

- **One polling loop** `GET /api/pulse`: one SQL statement, about 10 rows read, 0 writes.
  - Intervals: paused when the tab is hidden; 6 s with a PM thread open; 10–15 s with the shoutbox open; otherwise 30 s, backing off to 60 s and 120 s when idle.
  - The server sends a `next` minimum, adjustable via `app_settings` without a deploy.
- **Estimates:**

  | Day        | Requests | D1 writes |
  | ---------- | -------- | --------- |
  | Normal     | ~5k      |           |
  | Seed week  | ~20k     |           |
  | Reveal day | ~64k     | ~45k      |

  Reads are about 120 per feed view.

- **CPU targets (p99):** pulse and media < 1 ms, passkey < 3 ms, feed SSR < 5 ms.
- **Escape hatches:** raise the server pulse minimum, or Workers Paid ($5) for December only (set billing alerts first: Paid bills overage). Not an R2 custom domain: it would make media public and uncapped.
- **R2 is the only service that bills past its free tier** (Workers and D1 just stop). Uploads are capped in `domain/limits.ts` (8 GB site, 1 GB and 200 a day per member), invites at 10 per member until an admin approves more, and the cron deletes orphaned objects. See the runbook, "Staying on the free plan".

## Schedule (Tue 10 Nov → Thu 3 Dec)

| Date       | Focus                                                                                                                                                                                                                                                                                                                        |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **10 Nov** | Node 26.13; scaffold SvelteKit 3.2 + adapter-cloudflare 8; opui-css (registry rc.2, else a tarball packed from PR #400 into `vendor/`); cssTarget; Paraglide; Drizzle + local D1; wrangler (prod + staging); CI on Node 26; friction log. **Spike:** deploy to workers.dev with SSR + a passkey round trip, and measure CPU. |
| 11 Nov     | Schema + triggers; domain (ids, tokens, sessions, invites, admin-links, permissions) + tests; hooks/CSP/guard; Miniflare harness                                                                                                                                                                                             |
| 12 Nov     | Passkeys: invite redemption, login, add/remove, admin links, bootstrap script; Playwright + virtual authenticator                                                                                                                                                                                                            |
| 13 Nov     | Device link (two-context e2e); App shell/nav; **theme.css v1**; language switcher                                                                                                                                                                                                                                            |
| 14 Nov     | Profiles, walls, wall events, avatar; **BP placeholder admin**; invites page + "Don't invite <BP>!" + seeding banner/meter                                                                                                                                                                                                   |
| 15 Nov     | Photos: resize worker, `/api/media`, `/media`, personal + shared albums; real iPhone WebP test                                                                                                                                                                                                                               |
| 16 Nov     | Timeline: composer, activities, Tabs, cursor, post detail, `/s/[id]`, edit/delete, text tokenizer                                                                                                                                                                                                                            |
| 17 Nov     | Comments + Reactions prototype on posts, wall posts, photos and comments (JS + no-JS e2e)                                                                                                                                                                                                                                    |
| 18 Nov     | Notifications + pulse + badges; **first prod deploy on fredahead.party**; PR preview pipeline. **Upstream port starts.**                                                                                                                                                                                                     |
| 19 Nov     | Gap components, PWA manifest, noindex/robots, error pages, axe pass, full Seed e2e; cron Worker; pure best-friend + points modules early if ahead                                                                                                                                                                            |
| **20 Nov** | **Seed code freeze.** Real-device pass; create BP placeholder in prod                                                                                                                                                                                                                                                        |
| 21 Nov     | Buffer; restore drill on the preview database; user bootstraps the admin in prod                                                                                                                                                                                                                                             |
| **22 Nov** | **Seed release.** First invites. Monitor budgets.                                                                                                                                                                                                                                                                            |
| 23 Nov     | Feedback fixes; friends; status line                                                                                                                                                                                                                                                                                         |
| 24 Nov     | Best friends + meme cards + 💔 + regained (3-user e2e)                                                                                                                                                                                                                                                                       |
| 25 Nov     | PMs (bubbles, inbox, seen, reactions). **Upstream port timebox ends.**                                                                                                                                                                                                                                                       |
| 26 Nov     | Shoutbox; @mention autocomplete everywhere; mention notifications                                                                                                                                                                                                                                                            |
| 27 Nov     | Points + leaderboard + level-ups; visitor log. **Checkpoint**: protect claim/reveal, then best friends, PMs, shoutbox, theming, mentions, points, polls, visitor log, status                                                                                                                                                 |
| 28 Nov     | Polls; profile theming + cssTarget e2e guard                                                                                                                                                                                                                                                                                 |
| 29 Nov     | Reveal: claim, printable card, splash, co-admin + crown; birthdays (banner, cron, crowns); fake-time rehearsal on a PR preview                                                                                                                                                                                               |
| **30 Nov** | **Feature freeze.** Regression, devices, budgets, translation review                                                                                                                                                                                                                                                         |
| 1 Dec      | Buffer; user rehearses the claim on a PR preview; generate the real claim token and **print the card**                                                                                                                                                                                                                       |
| **2 Dec**  | **Code freeze 12:00**; final prod deploy; Time Travel bookmark                                                                                                                                                                                                                                                               |
| **3 Dec**  | **Reveal.** Hotfixes only via PR + preview.                                                                                                                                                                                                                                                                                  |

**Upstream Reactions port (18–25 Nov, about 1.5 dev-days, off the critical path):**

- New branch from the felix-bohlin/ui v6 head that supersedes #422.
- Re-apply Menu `orientation`, the Message `actions` slot and Reactions in `.astro`, then `pnpm build-components`.
- Hand-written React ledger entry, oxfmt, CHANGELOG under "6.0.0 - Unreleased", upstream style rules, `test:apps`.
- fredahead stays on rc.2 until after 3 Dec.

**Gap-component PRs (18–25 Nov, same upstream session, after Reactions):**

- Order: Skeleton → Empty state → Pagination → File upload.
- Each is one PR.
- Whatever misses the 25 Nov cutoff, plus Combobox, moves to the week after 3 Dec.
- The upstream work never blocks a fredahead milestone.

**Critical path:** scaffold/spike → sessions → passkeys → media → feed → reactions → prod on the domain (**the domain must be live by 16 Nov**) → seed freeze → best friends → claim/reveal → printed card.

## Top risks → mitigations

| Risk                      | Mitigation                                                                                                                       |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| rc.2 unpublished          | Vendored tarball from PR #400 until it is published; swap before the seed freeze                                                 |
| Node 26                   | nvm in the sandbox; `.node-version` + `setup-node` in CI; a single tool falls back to Node 24 if it breaks                       |
| 10 ms CPU                 | Day-1 spike, per-route targets, no heavy dependencies, Observability, upload fallbacks                                           |
| 100k requests/day         | Free static assets, adaptive pulse with a server-controlled minimum, immutable media, daily monitoring                           |
| D1 writes                 | Minimal indexes, trigger counters, throttled visits and session refresh, who-reacted on demand                                   |
| Passkeys on older devices | Device link + admin links + a help page; test matrix iOS 16+, Android 9+, Windows Hello, Mac                                     |
| Old browsers              | Conditional `invokers-polyfill`; "update your browser" notice where `light-dark()` is missing                                    |
| Surprise leak             | No BP name on public pages, titles or OG tags; noindex + `X-Robots-Tag`; strict Referrer-Policy; invite warning + seeding banner |
| Data loss                 | D1 Time Travel + weekly export to R2 (90 days); bookmark before migrations; restore drill on 21 Nov                              |
| Phase-2 overrun           | Domain logic written early, 27 Nov checkpoint, protect order                                                                     |

## Verification

- **Vitest unit tests** (`src/lib/domain/*.test.ts`, ≥90% coverage):
  - best-friend machine: table-driven, plus random-sequence invariants (symmetric, exclusive, friends-only)
  - points config validation and levels
  - permissions matrix; invites (14-day expiry, single use) and admin links
  - sessions; device-link transitions
  - text tokenizer; feed cursor; notification grouping; Stockholm birthdays/DST/Feb 29
  - profile-theme validation; polls; pulse intervals
- **Vitest integration tests** (`getPlatformProxy` Miniflare D1/R2 + migrations): invite race atomicity, claim, device-link claim guard, `subjects` cascades, trigger counters, best-friend batch incl. a unique-violation path, notification aggregation, feed filters, reconcile = triggers.
- **Playwright smoke tests:**
  - Setup: `vite build` + `wrangler dev`; projects for desktop, Pixel 7, and no-JS; WebAuthn virtual authenticator over CDP; axe on the key pages.
  - Flows:
    1. invite → register → welcome
    2. logout → passkey login
    3. device link (two contexts)
    4. admin link
    5. post with photos (WebP + `Cache-Control`)
    6. comment + reaction with JS and without JS
    7. wall post on BP → feed event
    8. language persists
    9. cssTarget themed-profile guard
    10. best friends with 3 users → meme card + 💔
    11. PM + seen
    12. shoutbox
    13. BP claim → splash → wall
- **Local:** `pnpm dev` (Vite + platformProxy), `pnpm preview` (build + wrangler dev for realistic CPU and CSS), `ALLOW_FAKE_NOW` on previews/e2e for birthday and reveal rehearsals, phones via PR preview URLs.
- **CI:** `ci.yml` (check, lint, vitest, build, Playwright); `preview.yml` (preview D1 migrations + `wrangler preview --name pr-<n>`); `deploy.yml` on main (bookmark → migrations → deploy app + cron → smoke `GET /login`).
- **Done per feature:** domain tests + one integration test + an e2e step for user flows + clean `svelte-check` + a friction-log entry for any OPUI gap.

- **Fredahead follow-ups done first**: a phone checklist page (results saved for Claude to read), send buttons inside chat and comment fields, and the Knuff line.

## Decisions (from the grilling session)

### Product

- **Seeded surprise:**
  - Friends get invites first and fill the birthday person's (BP) wall.
  - BP's profile is **pre-created by the admin** (name, avatar) so friends can write on the wall.
  - Until the reveal, invite screens say "Don't invite <BP>! 🤫".
  - On 3 Dec, BP gets a **printed card** (a printable page we build) whose QR opens a claim link: create a passkey → confetti "Grattis!" splash → their wall.
  - BP becomes **co-admin** with a permanent crown. A site-wide birthday banner shows that day.
- **Releases:**
  - **Seed (~22 Nov):** invites, passkey auth + helpers, profiles + walls, timeline, photos/albums, comments, reactions, theme, sv/en, BP pre-creation, notifications.
  - **By 3 Dec:** everything else (status, visitor log, shoutbox, friends + best friends, points & leaderboard, @mentions, PMs, polls, profile theming, reveal/claim, birthdays).
  - The BP sees the full site on the day.
- **Seeding mode (seed release → reveal):** a banner on every page ("Shh! Fredahead opens for <BP> on 3 Dec. Write on their wall, add photos, invite friends (not <BP>!)") plus a shared progress meter (wall posts / photos). It disappears on reveal.
- **Access:**
  - **Anyone can create invite links, anytime.** Links are single-use with a **14-day expiry** and no count limit. The profile shows "Invited by <name>".
  - No public signup. Members-only, `noindex`, mobile-first, installable PWA manifest (no push).
- **Language:** sv + en with a switcher. Default is the browser language if it's sv or en, else sv. The choice is saved on the account, with a cookie before login.
- **Look:** OPUI components used as they are, themed hard via tokens toward a 2000s-community feel.
  - **I draft `theme.css`** in `@layer theme.custom`, starting from OPUI's `themes/brutalist.css` (hard borders and shadows). The user art-directs.

### Features

- **Profile:**
  - avatar, display name, username slug, plain-text "presentation", status/mood line, optional birthday (day + month)
  - **wall** (others post here; replaces the guestbook)
  - friends list + count, best friend, level/title
  - **visitor log: last 10 unique visitors, visible to everyone**, own visits excluded
  - **profile theming**
- **Profile theming:** source color (`--ui-palette-source`), light/dark/auto, a heading font from a curated list, and a "vibe" preset (soft / brutalist / glossy → radius, borders, shadows). Scoped to the profile (`.ui-palette` + knobs).
- **Shared home timeline:**
  - Your own posts appear there. Wall posts stay on the wall and appear only as a compact event ("Anna wrote on Erik's wall").
  - One feed: posts as cards, events as compact rows between them, OPUI Tabs filter (All / Posts / Events).
  - Events: new member, now friends, best-friend changes (meme card), status change, wall post, level up, birthdays, polls.
- **Posts:** plain text plus extras (line breaks, auto-links, @mentions, emoji), up to about 6 photos, or **poll mode** (question, 2–6 options, single choice, optional end time, results after voting). Polls are timeline posts only.
- **Comments:** flat, on posts, wall posts and photos.
- **Reactions:**
  - Slack-style (PR #422 model): several per person, a count per emoji, 👍 is the one-tap "like", a + button opens a horizontal Menu.
  - Set: 👍 ❤️ 😂 😮 😢 🎉 🎂 🔥 🍑 🍆.
  - On posts, wall posts, comments, photos and PM messages.
  - A "who reacted" page (`/s/<id>/reactions`; planned as a popover).
- **@mentions:** custom autocomplete (OPUI gap) in posts, wall posts, comments and the shoutbox.
- **Shoutbox:** global. Desktop side column / mobile OPUI Drawer from a floating button. Latest 200 shown. Polls about every 10 s while open.
- **PMs:** 1:1 only. OPUI Message bubbles + Inbox block, unread badge, "seen" marker, polling.
- **Photos:**
  - Only in posts (up to six). Albums were removed on 11 Nov (see the decision log). Images only.
  - Resized and compressed in the browser (WebP, about 2048 px plus a thumbnail), stored in R2.
- **Friends:** mutual requests, for fun (counts, "now friends" events). No content gating. Anyone can write on any wall.
- **Best friend** (one, mutual, exclusive, must already be friends):
  - Requesting warns you if you'd drop your current best friend. If the recipient has one, they're told "accepting ends your best friendship with C".
  - On accept: the exes get 💔 notifications, and the timeline posts a generated card in the "Friendship ended with Mudasir" meme format: "Friendship ended with C. Now A is my best friend." (avatars shaking hands, ex crossed out), one per side that dropped someone.
  - Pairing again with an ex posts a "Friendship regained" card. A solo breakup posts "Friendship ended with C."
- **Points & levels:**
  - A data-driven engine with **one config file the user fills in** (actions → points, thresholds → sv/en titles). It ships with placeholders.
  - Level shown on profile and avatar, plus a **leaderboard** page.
- **Birthdays:** yearly for all members. Temporary crown, home banner, "write on their wall" event. The BP keeps a permanent crown.
- **Notifications:** in-app only (polling badge + list). Triggers: wall post, comment, reaction (one notification per item that updates itself and returns to unread: "Anna, Erik and 3 others reacted 🎂"), mention, friend and best-friend requests, being dropped as best friend 💔, PM, birthdays.
- **Moderation:** edit or delete your own content anytime ("edited" marker). Wall owners can delete posts on their wall. Admins can delete anything. A deleted account's content shows as "Former member". No report queue.
- **Removed:** forum (the user changed their mind), diary.

### Auth

- **Passkeys** (WebAuthn) as the main login, created during invite redemption. Cheap on CPU, so it fits the Workers free plan's 10 ms CPU.
- **"Phone approves computer":** the computer shows a short code + QR, the logged-in phone approves, then it offers to save a passkey on the computer.
- **Admin one-time login links** (sent over SMS/WhatsApp) for recovery. **Year-long rolling sessions.** Plain-language sv/en copy.
- No passwords, no email provider.

### Stack and ops

- **SvelteKit (Svelte 5)** + `@sveltejs/adapter-cloudflare`, on **Cloudflare Workers + D1 + R2**.
- Domain **fredahead.party** (bought at a .se registrar, nameservers moved to Cloudflare).
- **`opui-css@6.0.0-rc.2` pinned exactly.** The user publishes rc.2 to `next` first.
  - OPUI only, no other UI/CSS library. Gaps are built from Open Props tokens in the OPUI style.
  - **Friction log** in [`docs/opui-log.md`](opui-log.md), kept up to date and indexed in [felix-bohlin/ui#443](https://github.com/felix-bohlin/ui/issues/443).
- **Reactions upstream:**
  - Prototype in fredahead from PR #422's `elements/reactions.js`, adding progressive-enhancement `<form>` + `aria-pressed` buttons, a pending state, standalone styling, who-reacted, and Svelte types.
  - **In parallel**, port the improvements to felix-bohlin/ui as a **new branch + PR from the v6 head that supersedes #422**:
    - re-apply the Menu orientation, Message actions slot and Reactions in `.astro`, then `pnpm build-components`;
    - add the hand-written React wrapper to the ledger;
    - oxfmt; the CHANGELOG entry goes under "6.0.0 - Unreleased" (felix-bohlin/ui's changelog test allows no other unreleased section);
    - pass test:apps.
  - Needs push access to felix-bohlin/ui added to the session.
- **Other upstream contributions** (OPUI gap components built in fredahead):
  - **One PR per component** on felix-bohlin/ui, each on its own branch from the v6 head.
  - Each PR is **full upstream-ready**: `.astro` source, `pnpm build-components` (Svelte/Vue/React), generated examples, a docs page, Playwright + parity tests, oxfmt, a CHANGELOG entry under "6.0.0 - Unreleased". The PR description names fredahead as the real-world use case.
  - Candidates, all on OPUI's planned list in issue #441:
    - **Skeleton**
    - **Empty state**
    - **Pagination / Load more** (cursor-based, plain-link fallback without JS)
    - **Combobox** (generic, with @mention as a docs example)
    - **File upload / photo picker** (previews, progress, a hook for resizing before upload)
  - RelativeTime is excluded, because OPUI's TODO says it isn't planned.
  - To make porting a copy, these are built in fredahead under `src/lib/opui-next/` in upstream shape: a Svelte component plus CSS in OPUI's layers and `--_*` input conventions.
  - **Timing:** open each PR once its fredahead version has settled, timeboxed, with a **25 Nov cutoff**. Anything not ready by then waits until after 3 Dec.
  - Realistically before the cutoff: Skeleton, Empty state, Pagination, File upload (built 15–19 Nov). Combobox can't make it, because the @mention autocomplete is built on 26 Nov, so its PR comes **after the birthday**.
- **Quality:** Vitest on the domain logic (best-friend state machine, points, permissions, invites, auth/session, device link). Playwright smoke e2e for the main flows. Weekly D1 export → R2, on top of D1 Time Travel (moved from a Cron Trigger to a GitHub Actions `wrangler d1 export` with a restore drill on Day 21).
- **Deploys:** PRs into `main` → GitHub Actions (Node 26) deploys production. Every PR gets a Worker Preview with its own D1/R2.

## Known OPUI facts that shape the build

- `engines.node >= 26.10`. With pnpm that's a warning, not an error, and Fredahead builds and tests on the sandbox's Node 22; dev and CI use Node 26 anyway, to match.
- The Astro build uses `AsyncLocalStorage`; we use the Svelte package. Workers still need `nodejs_compat` for some deps.
- Vite 8 rewrites `light-dark()`, so `.ui-light`/`.ui-dark`/`--ui-color-scheme` per section need `build.cssTarget: ["chrome123","edge123","firefox120","safari17.5"]`. This is critical for profile theming.
- Nuxt/SvelteKit setup: `@import "opui-css/css/imports.css"`. Svelte components from `opui-css/svelte` (Svelte ≥ 5.57).
- Missing in OPUI (build ourselves, log as friction): skeleton, pagination/infinite load, empty state, file upload UI, combobox/@mention, relative time, icons (bring inline SVG), Menu arrow-key nav.
- Pieces to use: Avatar/AvatarGroup + Badge, Card (`as="article"`, media, `.ui-card-link`), Textarea (characterCount), Message, Tabs, Menu, Dialog, Drawer, Toast, Chip, List, Carousel, Timeline, Tooltip/Anchor (hover cards), One-time code (device-link code entry), blocks (Chat, Inbox, Notifications, App shell, User directory, Sign in/up, Account settings).

## Prerequisites the user must do

1. Tag and publish `opui-css@6.0.0-rc.2` to `next`.
2. Buy `fredahead.party` and point it at Cloudflare.
3. Create a Cloudflare account and an API token, and add GitHub secrets (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`).
4. Add push access to `felix-bohlin/ui` to the session when the Reactions port starts.
5. Fill in the points config.
6. ~~Give the BP's name~~ (Fredrik Berg Anker, 10 Nov) and a profile picture (upload it on `/admin/bp`).
7. Art-direct the theme draft.

## Architecture

### Facts verified 10 Nov

- **opui-css on npm:** `next` = 6.0.0-rc.1, so rc.2 is unpublished. rc.2 (PR #400) has no Menu `orientation`, no Message `actions` slot and no Reactions, so fredahead backports them in `src/lib/opui-next/`, laid out like upstream.
- **SvelteKit 3.2:** config lives in `sveltekit({...})` inside `vite.config.ts`; `svelte.config.js` is gone. Copy `opui:tests/apps/sveltekit/vite.config.ts`.
- **adapter-cloudflare 8:** the worker exports only `fetch`, so cron is a separate small Worker in `workers/cron`.
- **Libraries:** `@simplewebauthn/server` 14 (WebCrypto, no `node:` imports), Paraglide 3 (needs `nodejs_compat`), drizzle-orm 0.45 + drizzle-kit 0.31 (not 1.0 rc), Vitest 5 _without_ the workers pool (it only supports Vitest 4). Integration tests use `getPlatformProxy` (Miniflare).
- **Node:** 26.13 via `/opt/nvm`.
- **D1 free plan:** every index entry counts as a row written, so keep indexes minimal.

### Layout (dependency rule: routes → services → domain + repos)

```
vite.config.ts            paraglide + sveltekit({adapter, csp}) + build.cssTarget
wrangler.jsonc            app Worker: nodejs_compat, D1 "DB", R2 "MEDIA", previews block (own D1/R2), env.dev (local)
workers/cron/             daily cron Worker (birthdays, sweeps), weekly stats reconcile + D1 export → R2 "BACKUPS"
drizzle/                  0000_init.sql, 0001_triggers.sql (custom)
messages/{sv,en}.json     project.inlang (baseLocale sv)
docs/runbook.md           (friction log lives in docs/opui-log.md)
src/lib/domain/           PURE TS (clock/RNG injected), unit-tested: ids, tokens, sessions, invites, admin-links,
                          device-link, permissions, friends, best-friends, points, reactions (emoji catalog),
                          text (linebreak/autolink/@mention tokenizer, no {@html}), feed, notifications,
                          birthdays (Europe/Stockholm, Feb 29), profile-theme, polls, pulse, validation (valibot)
src/lib/config/points.ts  THE file the user fills in (`satisfies PointsConfig`, validated by a test)
src/lib/server/           db/schema.ts, repos/*, services/* (read → pure domain fn → ONE db.batch()),
                          auth/ (webauthn, HMAC signed cookies, sessions), media/ (R2), actions.ts (PE respond helper)
src/lib/client/           pulse.svelte.ts (single poll loop), image-resize(.worker).ts, webauthn.ts, polyfills.ts
src/lib/opui-next/        upstream-shaped backports: elements/reactions.js, components/Reactions/*, css/{reactions,
                          menu-horizontal,message-actions}.css; copied to felix-bohlin/ui for the port
src/lib/components/       app components from OPUI + gaps/ (Skeleton, EmptyState, RelativeTime, LoadMore, Icon)
src/lib/styles/           theme.css (@layer theme.custom, from brutalist + vibes), fonts.css
```

D1 has no interactive transactions. Every write is: read, compute effects, then one `db.batch()`. Preconditions are guarded by an `assert()` row trick (a `batch_guard` table with `CHECK(ok=1)`) plus unique indexes, with one retry. Ids are app-generated and time-ordered integers, which double as cursors.

### Schema (Drizzle/SQLite, highlights)

- **Polymorphic targets via `subjects`** (id, kind post|comment|photo|message, owner_id, reaction_counts JSON, comment_count).
  - posts, comments, photos and pm_messages share their PK with `subjects` (FK + CASCADE).
  - reactions, comments, notifications and activities point at `subject_id`.
  - This gives real cascades for "admins delete anything" and account deletion.
- **Identity:**
  - `users`: role, status placeholder|active|deleted, is_birthday_person, claim_token_hash, birthday day/month, locale, profile_theme JSON, status_text, best_friend_id. **UNIQUE(best_friend_id) WHERE NOT NULL**, so exclusivity is a DB guarantee.
  - `user_stats`: trigger-maintained counters that feed points.
  - `credentials`, `sessions` (sha256 of token), `device_links`, `admin_login_links`.
  - `invites` (token hash, inviter, **14-day expiry**, used_by).
  - `app_settings` (pulse minimum, maintenance banner).
- **Social:** `friendships` (low/high pair), `friend_requests`, `bf_requests` (one outgoing per user), `bf_history` (to detect "regained"), `profile_visits` (PK profile+visitor, throttled upsert).
- **Content:** `posts` (wall_owner_id nullable, kind text|poll), `poll_options`/`poll_votes`, `photos` (R2 key, state unattached|ready), `post_photos`, `comments`, `reactions` PK(subject,user,emoji) with the 10 emoji ids in a CHECK, `pm_conversations` (read pointers on the row), `pm_messages`, `shouts`, `activities` (kind, feed_class post|event, coalesce_key), `notifications` (UNIQUE(recipient, group_key) for grouping), `r2_trash`.
- **Points:** derived from `user_stats` + config at read time. No ledger, so filling in the config later applies to all past activity at once.
- **Triggers:** subject cleanup, reaction_counts, counters, R2 trash.

### Routes (all members-only except auth/token routes; token GETs have no side effects because of link previews)

- **Auth/token routes:** `/login` (conditional UI + button), `/link` (computer side of the device link), `/invite/[token]`, `/claim/[token]`, `/l/[token]` (admin login link), `/media/[...key]` (session-checked R2, immutable private cache).
- **APIs:** `/api/auth/passkey/{options,register,login}`, `/api/device-link{,/status,/claim}`, `/api/pulse`, `/api/media` (upload), `/api/feed`, `/api/reactions/[subject]` (who reacted).
- **`(app)`:**
  - `/` feed with `?tab=all|posts|events&before=`, `/welcome`, `/reveal`, `/approve[/code]`
  - `/s/[id]` (subject permalink + react/comment/edit/delete actions), `/p/[id]`
  - `/u/[username]` (wall, visitor log, friend/best-friend/status actions), `/u/[username]/friends`, `/photos/[id]`
  - `/notifications`, `/messages[/username]`, `/members`, `/leaderboard`, `/invites`
  - `/settings/{,language,theme,security}`
  - `/admin/{login-links,bp,bp/card (printable QR card),members/[id],settings}`

### Key flows

- **Passkeys:**
  - The challenge lives in an HMAC-signed `__Host-` cookie, so there are zero D1 writes before login.
  - Invite or claim registration ends in one batch: assert token → user + credential + invite used + session + `joined` activity + inviter notification.
  - Login: `autocomplete="username webauthn"` conditional UI, plus a button. Fallback links go to `/link` and to "ask admin for a link".
  - Sessions: a 365-day cookie, extended only when fewer than 335 days remain.
  - **rpID = fredahead.party from the very first real passkey, so nobody is invited before prod runs on the domain.**
- **Phone approves computer:**
  - The computer creates a link (6-char code from an unambiguous alphabet, 5-minute TTL), keeps the poll secret in a cookie, shows the code and a QR, and polls every 2.5 s.
  - The logged-in phone opens `/approve/[code]`, sees device, city and time, and approves.
  - The computer claims the session only with the matching poll secret, then is offered "save a passkey here".
  - Creating links is rate-limited.
- **Best friend:** a pure state machine (`request`, `accept`, `decline`, `cancel`, `end`, `unfriend`).
  - On accept, each side with an ex gets `endPair` + a 💔 notification, then `pair`, both outgoing requests are cleared, and the activities are written.
  - Activities: a meme card per side that dropped someone (flagged `regained` if in history); `bf_regained` if nobody was dropped but the pair is in history; otherwise a compact `bf_new` row.
  - The ex rows are set to NULL before the new pair, because of the unique index.
  - Meme card: an HTML/CSS component (avatars, handshake SVG, red cross over the ex). Nothing is generated on the server.
- **Images:**
  - In the browser: a Web Worker draws onto an OffscreenCanvas and outputs WebP (2048 px q0.82 + 480 px thumbnail; avatar 512/128). If WebP encoding isn't supported (some Safari builds), it lazily loads `@jsquash/webp`. EXIF is stripped.
  - On the server: `POST /api/media` checks size limits and WebP magic bytes, then puts both files in R2. No processing.
  - If multipart parsing proves too slow, fall back to raw PUTs, then presigned R2.
- **Reactions (prototype in `opui-next`):**
  - `<form method=post action="/s/{id}?/react">` with `aria-pressed` submit buttons. `name=add|remove`, `value=emoji` make it idempotent.
  - A + button opens a horizontal Menu of submit items, and a "who reacted" link goes to a page.
  - The element (from PR #422) sets the pending state on the submitter, ignores repeat clicks, closes the popover and announces the result.
  - `respond()` returns data to `use:enhance`, or a 303 back without JS. Updates wait for the server; nothing is optimistic.
- **Profile theming:**
  - `ThemeScope` on the profile `<main>`: `.ui-palette` + `fh-vibe-*` + optional `.ui-light`/`.ui-dark` + inline `--ui-palette-source` / `--ui-font-heading`.
  - The values are validated, and the fonts come from a curated self-hosted list.
  - **`build.cssTarget` is required, and an e2e test against the built Worker guards it.**
- **Feed:**
  - Everything shown is a row in `activities`: a timeline post is `feed_class=post`, while wall posts and the rest are events.
  - Cursor `id < before`, 16 per page; posts, photos, polls, my reactions and the latest 2 comments are loaded in one batch. "Photos added" rows coalesce per hour.
  - Tabs: OPUI radio Tabs + `goto('?tab=')`. They have no link mode, which goes in the friction log.
  - Pulse `feedHead` drives a "N new posts" pill.

### Budgets (Workers free: 100k req/day, 10 ms CPU; D1 100k writes/day, 5M reads/day)

- **One polling loop** `GET /api/pulse`: one SQL statement, about 10 rows read, 0 writes.
  - Intervals: paused when the tab is hidden; 6 s with a PM thread open; 10–15 s with the shoutbox open; otherwise 30 s, backing off to 60 s and 120 s when idle.
  - The server sends a `next` minimum, adjustable via `app_settings` without a deploy.
- **Estimates:**

  | Day        | Requests | D1 writes |
  | ---------- | -------- | --------- |
  | Normal     | ~5k      |           |
  | Seed week  | ~20k     |           |
  | Reveal day | ~64k     | ~45k      |

  Reads are about 120 per feed view.

- **CPU targets (p99):** pulse and media < 1 ms, passkey < 3 ms, feed SSR < 5 ms.
- **Escape hatches:** raise the server pulse minimum, or Workers Paid ($5) for December only (set billing alerts first: Paid bills overage). Not an R2 custom domain: it would make media public and uncapped.
- **R2 is the only service that bills past its free tier** (Workers and D1 just stop). Uploads are capped in `domain/limits.ts` (8 GB site, 1 GB and 200 a day per member), invites at 10 per member until an admin approves more, and the cron deletes orphaned objects. See the runbook, "Staying on the free plan".

## Schedule (Tue 10 Nov → Thu 3 Dec)

| Date       | Focus                                                                                                                                                                                                                                                                                                                        |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **10 Nov** | Node 26.13; scaffold SvelteKit 3.2 + adapter-cloudflare 8; opui-css (registry rc.2, else a tarball packed from PR #400 into `vendor/`); cssTarget; Paraglide; Drizzle + local D1; wrangler (prod + staging); CI on Node 26; friction log. **Spike:** deploy to workers.dev with SSR + a passkey round trip, and measure CPU. |
| 11 Nov     | Schema + triggers; domain (ids, tokens, sessions, invites, admin-links, permissions) + tests; hooks/CSP/guard; Miniflare harness                                                                                                                                                                                             |
| 12 Nov     | Passkeys: invite redemption, login, add/remove, admin links, bootstrap script; Playwright + virtual authenticator                                                                                                                                                                                                            |
| 13 Nov     | Device link (two-context e2e); App shell/nav; **theme.css v1**; language switcher                                                                                                                                                                                                                                            |
| 14 Nov     | Profiles, walls, wall events, avatar; **BP placeholder admin**; invites page + "Don't invite <BP>!" + seeding banner/meter                                                                                                                                                                                                   |
| 15 Nov     | Photos: resize worker, `/api/media`, `/media`, personal + shared albums; real iPhone WebP test                                                                                                                                                                                                                               |
| 16 Nov     | Timeline: composer, activities, Tabs, cursor, post detail, `/s/[id]`, edit/delete, text tokenizer                                                                                                                                                                                                                            |
| 17 Nov     | Comments + Reactions prototype on posts, wall posts, photos and comments (JS + no-JS e2e)                                                                                                                                                                                                                                    |
| 18 Nov     | Notifications + pulse + badges; **first prod deploy on fredahead.party**; PR preview pipeline. **Upstream port starts.**                                                                                                                                                                                                     |
| 19 Nov     | Gap components, PWA manifest, noindex/robots, error pages, axe pass, full Seed e2e; cron Worker; pure best-friend + points modules early if ahead                                                                                                                                                                            |
| **20 Nov** | **Seed code freeze.** Real-device pass; create BP placeholder in prod                                                                                                                                                                                                                                                        |
| 21 Nov     | Buffer; restore drill on the preview database; user bootstraps the admin in prod                                                                                                                                                                                                                                             |
| **22 Nov** | **Seed release.** First invites. Monitor budgets.                                                                                                                                                                                                                                                                            |
| 23 Nov     | Feedback fixes; friends; status line                                                                                                                                                                                                                                                                                         |
| 24 Nov     | Best friends + meme cards + 💔 + regained (3-user e2e)                                                                                                                                                                                                                                                                       |
| 25 Nov     | PMs (bubbles, inbox, seen, reactions). **Upstream port timebox ends.**                                                                                                                                                                                                                                                       |
| 26 Nov     | Shoutbox; @mention autocomplete everywhere; mention notifications                                                                                                                                                                                                                                                            |
| 27 Nov     | Points + leaderboard + level-ups; visitor log. **Checkpoint**: protect claim/reveal, then best friends, PMs, shoutbox, theming, mentions, points, polls, visitor log, status                                                                                                                                                 |
| 28 Nov     | Polls; profile theming + cssTarget e2e guard                                                                                                                                                                                                                                                                                 |
| 29 Nov     | Reveal: claim, printable card, splash, co-admin + crown; birthdays (banner, cron, crowns); fake-time rehearsal on a PR preview                                                                                                                                                                                               |
| **30 Nov** | **Feature freeze.** Regression, devices, budgets, translation review                                                                                                                                                                                                                                                         |
| 1 Dec      | Buffer; user rehearses the claim on a PR preview; generate the real claim token and **print the card**                                                                                                                                                                                                                       |
| **2 Dec**  | **Code freeze 12:00**; final prod deploy; Time Travel bookmark                                                                                                                                                                                                                                                               |
| **3 Dec**  | **Reveal.** Hotfixes only via PR + preview.                                                                                                                                                                                                                                                                                  |

**Upstream Reactions port (18–25 Nov, about 1.5 dev-days, off the critical path):**

- New branch from the felix-bohlin/ui v6 head that supersedes #422.
- Re-apply Menu `orientation`, the Message `actions` slot and Reactions in `.astro`, then `pnpm build-components`.
- Hand-written React ledger entry, oxfmt, CHANGELOG under "6.0.0 - Unreleased", upstream style rules, `test:apps`.
- fredahead stays on rc.2 until after 3 Dec.

**Gap-component PRs (18–25 Nov, same upstream session, after Reactions):**

- Order: Skeleton → Empty state → Pagination → File upload.
- Each is one PR.
- Whatever misses the 25 Nov cutoff, plus Combobox, moves to the week after 3 Dec.
- The upstream work never blocks a fredahead milestone.

**Critical path:** scaffold/spike → sessions → passkeys → media → feed → reactions → prod on the domain (**the domain must be live by 16 Nov**) → seed freeze → best friends → claim/reveal → printed card.

## Top risks → mitigations

| Risk                      | Mitigation                                                                                                                       |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| rc.2 unpublished          | Vendored tarball from PR #400 until it is published; swap before the seed freeze                                                 |
| Node 26                   | nvm in the sandbox; `.node-version` + `setup-node` in CI; a single tool falls back to Node 24 if it breaks                       |
| 10 ms CPU                 | Day-1 spike, per-route targets, no heavy dependencies, Observability, upload fallbacks                                           |
| 100k requests/day         | Free static assets, adaptive pulse with a server-controlled minimum, immutable media, daily monitoring                           |
| D1 writes                 | Minimal indexes, trigger counters, throttled visits and session refresh, who-reacted on demand                                   |
| Passkeys on older devices | Device link + admin links + a help page; test matrix iOS 16+, Android 9+, Windows Hello, Mac                                     |
| Old browsers              | Conditional `invokers-polyfill`; "update your browser" notice where `light-dark()` is missing                                    |
| Surprise leak             | No BP name on public pages, titles or OG tags; noindex + `X-Robots-Tag`; strict Referrer-Policy; invite warning + seeding banner |
| Data loss                 | D1 Time Travel + weekly export to R2 (90 days); bookmark before migrations; restore drill on 21 Nov                              |
| Phase-2 overrun           | Domain logic written early, 27 Nov checkpoint, protect order                                                                     |

## Verification

- **Vitest unit tests** (`src/lib/domain/*.test.ts`, ≥90% coverage):
  - best-friend machine: table-driven, plus random-sequence invariants (symmetric, exclusive, friends-only)
  - points config validation and levels
  - permissions matrix; invites (14-day expiry, single use) and admin links
  - sessions; device-link transitions
  - text tokenizer; feed cursor; notification grouping; Stockholm birthdays/DST/Feb 29
  - profile-theme validation; polls; pulse intervals
- **Vitest integration tests** (`getPlatformProxy` Miniflare D1/R2 + migrations): invite race atomicity, claim, device-link claim guard, `subjects` cascades, trigger counters, best-friend batch incl. a unique-violation path, notification aggregation, feed filters, reconcile = triggers.
- **Playwright smoke tests:**
  - Setup: `vite build` + `wrangler dev`; projects for desktop, Pixel 7, and no-JS; WebAuthn virtual authenticator over CDP; axe on the key pages.
  - Flows:
    1. invite → register → welcome
    2. logout → passkey login
    3. device link (two contexts)
    4. admin link
    5. post with photos (WebP + `Cache-Control`)
    6. comment + reaction with JS and without JS
    7. wall post on BP → feed event
    8. language persists
    9. cssTarget themed-profile guard
    10. best friends with 3 users → meme card + 💔
    11. PM + seen
    12. shoutbox
    13. BP claim → splash → wall
- **Local:** `pnpm dev` (Vite + platformProxy), `pnpm preview` (build + wrangler dev for realistic CPU and CSS), `ALLOW_FAKE_NOW` on previews/e2e for birthday and reveal rehearsals, phones via PR preview URLs.
- **CI:** `ci.yml` (check, lint, vitest, build, Playwright); `preview.yml` (preview D1 migrations + `wrangler preview --name pr-<n>`); `deploy.yml` on main (bookmark → migrations → deploy app + cron → smoke `GET /login`).
- **Done per feature:** domain tests + one integration test + an e2e step for user flows + clean `svelte-check` + a friction-log entry for any OPUI gap.
