# Fredahead's voice (Swedish + English UI copy)

Every text in `messages/sv.json` and `messages/en.json` is written in this
voice (rewritten 11 Nov 2026 at the owner's request). New copy follows it too.

Fredahead is a small, invite-only social network (about 50 friends), made as a
birthday present for Fredrik Berg Anker. It is a fond, playful remake of
early-2000s Swedish youth communities (Playahead, Lunarstorm, Snyggast) crossed
with a Facebook-style feed. Features: profiles with a wall ("Väggen"), a shared
feed, photos and albums, comments, emoji reactions, friends and one "bästis"
(best friend, with a "Friendship ended with…" meme), private messages and group
chats, a global shoutbox, points/levels and a leaderboard ("Topplista"), polls,
profile themes, birthdays, a secret "seeding" period before the birthday reveal,
passkey login (no passwords), Web Push, and a printable "wall book".

The owner's sample sentence (from an old community's sign-up page) is the
north star:

> "För att träffa alla superballa bejbs å använda alla häftiga finesser måste du
> registrera dig som medlem genom att svara på några kaxiga frågor om sånt som
> andra Fredaheadare! Nyfiket undrar om just dig."

## Swedish voice

- Cheeky, warm, a bit over-excited 2004 teen community. Fun to read, never mean.
- Write **"å"** instead of "och" (the sample does). Keep "att" as "att".
- Slang and words that fit: superballa/ball/balla, häftig(a), kaxig, grym(t),
  sjukt (as in "sjukt kul"), fett (sparingly), asså, typ, mysig, kul, hihi,
  tjena/tjabba/hallå där, bejbs, bästis, polare, kompis, Fredaheadare (members),
  kika, spana in, klottra (write on a wall), snacka, fixa, kram/puss å kram, <3,
  :) ;) :P (sparingly, not on every line).
- Quirky inverted phrasing is welcome now and then ("Nyfiket undrar om just
  dig."), but don't overdo it.
- Use exclamation marks generously in headings, toasts and hints; not on every
  button.
- Keep feature names recognizable: Väggen, Shoutbox, Topplista, Notiser,
  Meddelanden, Medlemmar, Foton, Album, Grupper/gruppchatt, Bästis, Nivå, Poäng,
  Omröstning. You may add flavor around them ("Väggen", "klottra på väggen").
- It's fine to keep a string as it is when it's already short and fitting, or
  when changing it would only add noise (e.g. "Admin", a plain "Spara").

## English voice

- The same personality in early-2000s English: rad, awesome, sweet, totally,
  cool, babes (sparingly), w00t (rarely), "ur" NO (keep spelling normal), :)
  ;) <3 sparingly. Members are "Fredaheaders".
- Natural English, not a word-for-word translation of the Swedish.

## Hard rules (both languages)

1. **Placeholders must stay exactly the same**: every `{name}`, `{count}`,
   `{owner}` etc. in the original must appear in the new text, spelled the same,
   and no new placeholders may be added. Text like `"{count}"` inside a value
   is a placeholder too.
2. **Non-string values** (objects/arrays with `declarations`, `selectors`,
   `match`) are plurals: keep the structure, `declarations`, `selectors` and the
   `match` keys EXACTLY; only rewrite the strings inside `match`.
3. **Clarity first where it matters.** The voice adds attitude, it never hides
   meaning:
   - Buttons and menu items: short (about the same length as now, max ~3
     words), say what happens. Two different buttons on the same page must not
     get the same text.
   - Form field labels: clear about what to type.
   - Errors: say what went wrong and what to do (e.g. "Hoppsan! Skriv något
     först." / "Whoops! Write something first.").
   - Security, passkey, account-deletion, data-export, invite and admin-link
     copy: keep every fact and warning accurate (what happens, what can't be
     undone, who sees what). Playful wrapper, same facts.
   - Screen-reader-only text and aria labels (keys like `*_label`, `*_unread`,
     `post_by`, `nav_open`, reaction names, "X av Y" counters, "Händelse:"
     prefixes, "Du" for yourself) stay plain and literal: short, descriptive,
     no jokes, no emoji. Reaction names (Gilla, Hjärta, Skratt, Wow, Ledsen,
     Fest, Tårta, Eld, Persika, Aubergine / Like, Heart, Laugh…) stay as they are.
4. **The birthday surprise must not leak**: keep the meaning of every seeding /
   "don't invite the birthday person" message exactly.
5. Keep emojis that are already there (they often carry meaning); add new ones
   only where they're fun and not in aria/sr-only text.
6. Keep `site_name` as "Fredahead". Keep language names ("Svenska", "English").
7. Keep text that's a format rather than words unchanged (dates like
   "{from} – {to}", "{number}. {title}", separators).
8. Don't translate or change product names: Fredahead, Shoutbox, passkey
   ("nyckel"/"passkey" as currently used), WhatsApp, SMS, PDF, iPhone, iPad.
