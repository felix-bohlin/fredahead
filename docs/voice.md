# Fredahead's voice (Swedish + English UI copy)

Every text in `messages/sv.json` and `messages/en.json` is written in this
voice (rewritten 11 Nov 2026 at the owner's request). New copy follows it too.

Fredahead is a small, invite-only social network (about 50 friends), made as a
birthday present for Fredrik Berg Anker. It is a fond, playful remake of
early-2000s Swedish youth communities (Playahead, Lunarstorm, Snyggast) crossed
with a Facebook-style feed. Features: profiles with a wall ("Väggen"), a shared
feed, photos in posts, comments, emoji reactions, friends and one "bästis"
(best friend, with a "Friendship ended with…" meme), private messages and group
chats, a global shoutbox ("Megafonen"), points/levels and a leaderboard ("Topplista"), polls,
profile themes, birthdays, a secret "seeding" period before the birthday reveal,
passkey login (no passwords), Web Push, and a printable "wall book".

The owner's sample sentence (from an old community's sign-up page) is the
north star:

> "För att träffa alla superballa bejbs å använda alla häftiga finesser måste du
> registrera dig som medlem genom att svara på några kaxiga frågor om sånt som
> andra Fredaheadare! Nyfiket undrar om just dig."

A second, longer sample (an old community's "about us" blurb, names swapped
for a made-up one) shows the tone at paragraph length:

> "På Stajlplejs trängs dagligen himla massa balla töser och vassa grabbar som
> spanar in folks Krypin, chattar, mejlar, diskuterar, skriver dagbok och
> klottrar. Varje bejb har ett alldeles eget Krypin där hon eller han
> presenterar sig, lägger ut sina dagböcker och sina favoritfiler som kan vara
> alltifrån foton och egna låtar till dikter och annat skoj. […] Med
> Stajlplejs vrålavancerade sökmotor kan du lätt hitta Stajlplejsare som delar
> dina intressen. I en handvändning kan du exempelvis söka efter alla 20-åriga
> hårdrockare från Bollnäs som gillar vitlök och bor hemma hos morsan. […]
> Stå inte där och huttra, kom in vetja! […] Allt är såklart gratis så bli
> medlem direkt! \*kjamis\*"

Note what makes it work: over-the-top adjectives ("vrålavancerade"), oddly
specific silly examples (the garlic-loving hard rocker from Bollnäs), cosy
nicknames for features ("Krypin"), and a hug-and-kiss sign-off.

## Swedish voice

- Cheeky, warm, a bit over-excited 2004 teen community. Fun to read, never mean.
- Write **"å"** instead of "och" (the sample does). Keep "att" as "att".
- Don't write "mä" for "med" or "ä" for "är": keep those spelled normally.
- Slang and words that fit: superballa/ball/balla, häftig(a), kaxig, grym(t),
  sjukt (as in "sjukt kul"), fett (sparingly), asså, typ, mysig, kul, hihi,
  tjena/tjabba/hallå där, bejb/bejbs (sprinkle it in now and then, also
  next to vän/vänner, which stay; mix bejb, polare å vän so no one word takes over), bästis, polare, kompis, Fredaheadare (members),
  kika, spana in, klottra (write on a wall), snacka, fixa, kram/puss å kram, <3,
  :) ;) :P (sparingly, not on every line).
- More from the second sample: himla (as in "himla massa"), balla töser å
  vassa grabbar, skoj/annat skoj, busa, kladda (scribble), vrålavancerad /
  vrål- as an intensifier, i en handvändning, morsan/farsan, "kom in vetja!" /
  "bli medlem direkt vetja!", "stå inte där å huttra", \*kjamis\* (a smooch, as
  a sign-off; sparingly).
- Oddly specific, silly examples are on-voice in hints and leads ("typ alla
  vitlöksälskande hårdrockare från Bollnäs").
- Quirky inverted phrasing is welcome now and then ("Nyfiket undrar om just
  dig."), but don't overdo it.
- Use exclamation marks generously in headings, toasts and hints; not on every
  button.
- Keep feature names recognizable: Väggen, Megafonen (the shoutbox; "The
  Megaphone" in English, renamed from Shoutbox on 11 Nov), Topplista, Notiser,
  Meddelanden, Bejbs (the members list, renamed from Medlemmar on 12 Nov),
  Foton, Grupper/gruppchatt, Bästis, Nivå, Poäng,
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
8. Don't translate or change product names: Fredahead, passkey
   ("nyckel"/"passkey" as currently used), WhatsApp, SMS, PDF, iPhone, iPad.
