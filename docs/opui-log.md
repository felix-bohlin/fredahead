# OPUI friction log

A running log of friction found while building [Fredahead](https://github.com/felix-bohlin/fredahead), a small SvelteKit 3 app on Cloudflare Workers, on `opui-css@6.0.0-rc.2`, and on `6.0.0-rc.3` since 11 Nov. This file is the log, kept up to date as the build goes on. The open entries are indexed in [felix-bohlin/ui#443](https://github.com/felix-bohlin/ui/issues/443), which `scripts/opui-index.ts` writes from the headings here. Launch moved from 3 Dec 2026 to a date not set yet, possibly Q2 2027. Entries get split into their own issues or PRs when they need discussion or a fix.

**Severity:** 🔴 blocker (needed a workaround to ship), 🟠 annoying (cost time), ⚪ nit.

Each entry has what happened, the workaround in Fredahead and a suggestion.

The open entries were checked against the `ui` source ([6d8b9b2](https://github.com/felix-bohlin/ui/commit/6d8b9b2)) and in Chromium on 12 Nov: `Checked` says what held, and the `Suggestion` after it is the refined one. Nothing was checked on a real device or with a screen reader.

## Open

### Theming

#### 🟠 No way to ship a second theme and switch between them at runtime

- Fredahead got a second site style ("Portalen": teal bars on a coral page, 1px frames with a bevel, square corners, small Verdana) that each member picks for themselves, next to the default ("Klistermärke", built on `themes/brutalist.css`). OPUI's themes all target `:where(html, .ui-palette, .ui-contrast-more)`, so there's no way to load two and pick one with a class: the second one has to be rewritten under a scope of its own.
- It gets fiddly where scopes nest. Every hue-bearing token has to be declared again on `.fh-style-portal .ui-palette`, or a themed part of the page falls back to the first theme's derived colors. And a `.ui-palette` scope that sets its own shapes (Fredahead's profile "vibes": soft, glossy) gets overridden by the second theme's palette-scope rule, since both are zero specificity and the theme comes later. The shape tokens had to go in a separate rule that skips those scopes (`.ui-palette:not(.fh-vibe-soft, .fh-vibe-glossy, …)`).
- The root of that `:not()` chain (from a review of this log, checked on rc.3 on 12 Nov): the example themes declare their knobs again on every `.ui-palette`, where `theme.css` keeps knobs such as `--ui-radius` on `html` only. With `--ui-radius: 20px` on an ancestor, a Button is 20px outside a nested `.ui-palette` and, inside it, 5px in brutalist, 6px in bootstrap and 0 in govuk (m3 and shadcn reset the token there too). The default theme keeps 20px. So a scope that only wants another color gets the theme's shapes back as well.
- Workaround ([`src/lib/styles/portal.css`](https://github.com/felix-bohlin/fredahead/blob/main/src/lib/styles/portal.css)): `:where(html.fh-style-portal)` for the source color, `:where(html.fh-style-portal, .fh-style-portal .ui-palette, …)` for the derived colors, and the shapes in their own rule as above. The server puts the class on `<html>` before the first paint.
- Checked: two themes can't share a page reliably: their rules have the same zero specificity in one layer, so in a nested `.ui-palette` the later file wins and tokens only one sets leak into the other. One theme per page needs no scoping: the docs site swaps the stylesheet, and each theme's `@layer` statement puts it in `theme.custom` wherever it loads.
- Suggestion:
  - Document the recipe: a theme is a stylesheet, so link the chosen one from the server (in Vite, `import href from "opui-css/themes/brutalist.css?url"`), and write an app's second style as a plain theme file.
  - In the example themes, declare the knobs on `:where(html)` and only derived and pinned roles on the palette scopes, as `theme.css` does. A unit test can hold it: a name from `theme.css`'s knob block is declared on `html` only.
  - No class-scoped copies and no split into color and shape files: an app that wants a theme's shapes with its own colors sets `--ui-palette-source`.

#### 🟠 brutalist ties `--ui-radius-x-small` to `--ui-radius`, so checkboxes turn round when an app raises the radius

- `themes/brutalist.css` sets `--ui-radius-x-small: var(--ui-radius)`, and Checkbox draws its corners with `--ui-radius-x-small`. That's fine in brutalist itself (its radius is 5px, so a 16px box gets 5px corners). Fredahead starts from brutalist and sets a friendly `--ui-radius: 14px`, so a 16px checkbox gets 14px corners and becomes a circle. Checkboxes then look like radio buttons: the group chat's "pick at least two people" list reads as "pick one", and so do "add people" and the "also delete everything" box when deleting an account. The base theme's `min(2px, var(--ui-radius))` doesn't have the problem. Found in a phone UX review on 12 Nov.
- Workaround: none, on purpose. Fredahead keeps the round checkboxes until the fix lands here (phase 2 of its [phone plan](https://github.com/felix-bohlin/fredahead/blob/main/docs/plan.md#phone-plan-12-nov-review)) rather than overriding the token.
- Checked: confirmed (14px corners on a 16px box). brutalist's own radius is 5px, not 0 as this entry said, and its 5px checkbox corners are on purpose (CHANGELOG), so `min(2px, …)` would change the theme's own look.
- Suggestion: `--ui-radius-x-small: var(--ui-radius-small)` in brutalist. That is `min(5px, var(--ui-radius))`: still 5px at the theme's own radius (no baseline changes) and 5px when an app raises it (measured at 14px). No clamp in Checkbox: the token is the theme's to set. A `themes.spec.ts` check that raises `--ui-radius` in every theme and expects a checkbox corner under half its size keeps it from coming back.

### Accessibility

#### 🟠 An initials Avatar as a link or button fails "label in name" with `aria-label`

- An Avatar link or button showing initials ("AG") needs a name, and the obvious one is `aria-label="Anna Grupp"` (or "Account menu for Anna Grupp"). axe's `label-content-name-mismatch` (WCAG 2.5.3, Label in Name) flags it, because the name doesn't contain the visible text "AG". A speech user saying "click AG" wouldn't hit it. Fredahead's axe check of a group chat page caught it on the account menu button and on the member avatars. Whether axe flags it depends on the initials (it didn't for "AA"), so it slipped through earlier passes.
- Workaround: no `aria-label`; the initials go in `<span aria-hidden="true">` and the name in `<span class="ui-sr-only">` inside the Avatar.
- Checked: there is no `label` prop, and the Avatar and Badge pages disagree (a `role="img"` span vs `aria-label` on the control). No pattern puts "AG" in the name, so none helps a speech user: hidden text only quiets axe. Initials stand in for a photo, which is the fair claim, not Label in Name.
- Suggestion: one `label` prop as the avatar's text, the way Badge has `label` with `dot`: the `alt` with a photo, visually hidden text next to `aria-hidden` initials. With it `src?: string` can fall back to the children (the prop unions entry below), and the types can require a name on a link or button. `alt` then has no job left, so drop it (one concept, one name). This reworks the unreleased Breaking entry "`Avatar` requires `alt` when `src` is set", and makes the Avatar and Badge pages agree.
- Decided (owner, 12 Nov): `label` replaces `alt`, which is a rename for 5.x users (a row in MIGRATING's Renames table). An avatar without `label` is decorative: `alt=""` on the photo, `aria-hidden` initials. A link or button avatar without a name is a type error and a dev warning. `src?: string` falls back to the children. Initials are not derived from `label` in 6.0.
- The initials themselves are easy to get wrong too. Fredahead built them in four places with `name.split(/\s+/).map((part) => part[0])`, which takes half of an emoji's surrogate pair, so a group chat named "Fredagsgänget 🍕" showed "F�" (found in a phone UX review on 12 Nov; fixed in felix-bohlin/fredahead@ca247a1 with one `initials()` helper). If the `label` prop derived the initials, by grapheme and skipping anything that isn't a letter, apps wouldn't each have to. Checked: which words and how many letters is policy more than plumbing, so if it's added, make it the fallback only (no children, no `src`), in one helper on `Intl.Segmenter`.

#### 🟠 Badge's label sits outside the element it wraps

- A Badge around a link (the notifications bell with an unread count) renders its screen-reader label as a sibling of the link, not inside it. Tabbing to the bell says "Notiser, länk", and the count is only found by reading the page line by line. On narrow screens, where the sidebar's counts are hidden, nothing else says it.
- Workaround: no Badge `label`; the count goes in the link's own name ("Notiser, 3 olästa").
- Checked: confirmed in `Badge.astro`: the label is a sibling of the slotted control. The page already says to put it in the control's name, with no example, and doing only that reads the count twice.
- Suggestion: an "On a button or link" example: the count in the control's name and `label=""` on the Badge, with `hideLabel` or `dot`. That keeps the indicator out of the accessibility tree, the way `alt=""` does for an image.
- With `dot`, the Svelte types make `label` required, even when the wrapped control's own name already carries the state. Fredahead's phone header (12 Nov) has a 📣 button named "Megafonen (nytt i Megafonen)" with a dot Badge around it, and passes `label=""` to satisfy the types. Suggestion: make `label` optional with `dot`, and say on the Badge page that the control's name should carry the state. Checked: requiring `label` with `dot` was a `TODO.md` decision, so that a dot is never unnamed by accident. `label=""` is the right way to say the control carries it, like `alt=""`, so keep it required and show that in the example.

#### 🟠 Visually hidden text escapes clipping and scrolling boxes, and Message's hidden author names do the same

- Fredahead's "LAJV!" news ticker is a long strip clipped by `overflow: hidden`, with visually hidden text inside (a mood emoji's name). `.ui-sr-only` is `position: absolute` with no inset, so it sits at its static position, far to the right in the strip. With no positioned box between it and the page, the clip doesn't apply to it. While the strip animates, its `translate` contains it. With reduced motion there's no transform, and the hidden text made a phone page 2665px wide: the browser zoomed the whole layout out, and scrolling to `#anchors` broke. A Playwright test with `reducedMotion: "reduce"` caught it; axe doesn't.
- The same in scrolling boxes, and with OPUI's own markup (measured on rc.3 on 12 Nov, after a review of this log found it in OPUI's Carousel and Message). `message.css` hides the author name of an outgoing bubble, and of every bubble after the first in a run, with `position: absolute` and `clip-path`, and no inset. Fredahead's chat thread is `Messages` in an `overflow-y: auto` box that wasn't positioned:
  - An open chat with 24 messages made a 390 × 664 phone page 2746px tall. The thread scrolled as it should, and the page behind it scrolled too, taking the reply box with it. 16 of the escaped elements were OPUI's hidden `.ui-header`s and 31 were Fredahead's own `.ui-sr-only` text (a delete label and a reactions status line per bubble).
  - The header's messages panel (a Popover with `PopoverContent` scrolling between a header and a footer) had 1378px to scroll in a 572px popover, from 10 hidden author names: the popover is the nearest positioned box, so it scrolled as a whole and its header and footer went with it.
  - Only reproduced with enough messages to scroll, so short test threads never showed it. Fredahead's phone test only checked for sideways scrolling.
- Workaround: `position: relative` on the clipping or scrolling box. Fredahead now has one rule for all of its scrolling boxes, and tests for the page's height in an open chat on a phone and for the panel.
- Checked: reproduced at 390px wide with plain markup: a clipped strip is 3001px wide, a Carousel with hidden text in its slides 4522px, Messages in an unpositioned scroller 1901px tall. An inset of 0 stops it but moves every hidden text to the corner of its containing block (the top of the thread, not its bubble). Positioning `.ui-content` would break the scroll shadows, which are absolutely positioned against the dialog. `container-type` and `overflow: clip` don't contain; `position: relative` and `contain: paint` do. In 8 of the 393 HTML examples a hidden element has no containing block inside its component: Checkbox, Radio, Switch, Copy, Message, Spinner in a Button, Sortable table, Toast.
- Suggestion:
  - Make it a rule: a component that hides text is that text's containing block. For Message that's `position: relative` on the bubble (`.ui-message > .ui-content`; measured: 664px again, in any scroller, Popover and Dialog included). The same on the other seven roots, and on `.ui-carousel`.
  - Test it the way the scan did: an e2e check over every example that no visually hidden element's containing block is outside the example.
  - `.ui-sr-only` can't be fixed from the inside without moving the text, so say in the Accessibility guide that a clipping or scrolling box around hidden text needs `position: relative` or `contain: paint`.

#### ⚪ Callout renders as `<article>`

- A Callout is a note inside a page, not a self-contained composition, but it renders as `<article>`. Pages that use `<article>` for their real content (posts in a feed or on a wall) get extra articles in the accessibility tree and in `article` selectors.
- Workaround: Fredahead's tests target posts as `article[id^="s-"]`.
- Checked: confirmed: a fixed `<article>`, no role, no `as`. Dropping `role="note"` was a `TODO.md` decision; the element wasn't part of it.
- Suggestion: render a `<div>`, with no role and no `as`. A caller who wants a region passes `role`, and the Accessibility notes already cover `role="status"`. 6.0 already changes Callout's markup, so this rewords the existing Breaking entry; after the release it would be a new one.
- Decided (owner, 12 Nov): a `<div>`, no role, no `as`, in the next prerelease.

### Components

#### 🟠 Dialog has no `closeOnNavigate`

- `Dialog` has no `closeOnNavigate` at all (Drawer does in rc.3, with the catch in the `closeOnNavigate` entry below), so Fredahead's new-chat dialog (a list of people as links) closes itself in `onNavigate`.
- Checked: confirmed: no prop and no script on Dialog.
- Suggestion: let the script read one attribute on any element, `dialog[data-close-on-navigate][open]` and `[popover][data-close-on-navigate]:popover-open`, next to Menus. Dialog, Drawer and Popover ([ui#445](https://github.com/felix-bohlin/ui/issues/445)) then share the prop and the HTML attribute, and it works on a plain `<dialog>` too. Keep it opt-in: a dialog that is a route has to stay open.

#### 🟠 Menu submit items don't close the menu: browsers ignore `command` on a submit button

- Menu gives every item without an `href` `command="hide-popover"`, including items passed `type: "submit"` (and `form`). The HTML spec skips the command on a submit button with a form owner, and Chromium says so in the console: "Buttons with an explicit type=submit will always submit a form, so command or commandfor attributes will be ignored." So the menu stays open after the choice.
- Found when a post's Edit and Delete moved into a "…" Menu on each post card (Delete is a submit button pointing at a hidden `<form>` with `form=`, so it works without JavaScript). With a `confirm()` before deleting, cancelling leaves the menu open, and the next click on "…" closes it instead of opening it. The account menu's language and log-out items have the same issue, hidden there because the page reloads.
- Workaround (Fredahead's `PostCard.svelte`): an `onclick` on the item that calls `hidePopover()` on the menu. A link item (Edit, handled in place with `preventDefault`) needs the same: it doesn't navigate, so rc.3's close on navigation doesn't close the menu.
- Checked: reproduced: a submit item logs the warning and stays open, and so does a link handled in place. HTML can't close a popover from either, and closing on `submit` misses the cancelled `confirm()`.
- Suggestion: don't render `command` and `commandfor` on submit and reset items. In a script Menu loads, close the menu on a click on a link, submit or reset item (not on `keepOpen` items, which then need a marker such as `data-keep-open`). Button items keep `command`, so nothing changes without JavaScript. This is option B of the `TODO.md` item "Menu: the link items in Basics and Custom…", declined when Menu had no script.
- Decided (owner, 12 Nov): do it, for submit, reset and link items only (a submenu trigger is a button in the menu too, so not for every item), in a new `elements/menu.js` that Menu loads next to `close-on-navigate.js`. This replaces the earlier `TODO.md` answer.

#### 🟠 `closeOnNavigate` closes on URL updates that don't leave the page

- `elements/close-on-navigate.js` closes on every Navigation API `navigate` event, and Chromium fires one for `history.replaceState` and for a hash change, not only for `pushState`. A filter popover that writes `?sort=new` as you choose, a "Load more" in a Drawer that grows the page through `?pages=2` (Fredahead's feed does that), or an in-page `#s-42` link would close a `closeOnNavigate` popover or Drawer, and every open Menu, right after the user's choice. It predates the Popover PR, since Drawer uses the same script.
- Workaround: Fredahead doesn't use `closeOnNavigate`; `AppShell.svelte` closes its drawers and popovers in SvelteKit's `onNavigate`, which only runs for page changes.
- Checked: reproduced. Two more cases: a hash-only `pushState` is a `push` with `hashChange` false, so hash routers still close; and a navigation cancelled by a later listener has already closed the menu, which is acceptable.
- Suggestion: close only when the navigation leaves the page: skip `hashChange` and downloads, and skip a `replace` to the same path. Checked in Chromium, with a table and a test plan, in [a comment on ui#445](https://github.com/felix-bohlin/ui/pull/445#issuecomment-6802233530). Add the two cases above to its unit test.

#### 🟠 A `<form>` around a Dialog's content and footer loses the dialog's layout

- A dialog that is a form (Fredahead's "new group chat": a name, people to tick, Back and Create in the footer) is naturally `<Dialog><DialogHeader/><form><DialogContent/><DialogFooter/></form></Dialog>`, so the footer's submit button is inside the form. `card.css` and `dialog.css` style the parts as direct children (`& > .ui-content`, `& > .ui-footer`), so with the form in between the content has no padding, doesn't scroll on its own and the footer isn't pinned. Nothing errors; the dialog just looks broken.
- Workaround: the `<form id>` goes inside `DialogContent`, and the footer's submit button points at it with `form="…"` (SvelteKit's `use:enhance` and the browser's validation both still work).
- Checked: reproduced (no padding, the dialog scrolls as a whole, the footer is `display: block`). OPUI's Server status block uses the shape that works: the form as the content part and `form=` on the footer button. Looking through the form would touch about 19 part selectors in four files.
- Suggestion: a Form dialog example and a line on the Dialog and Drawer pages: the form is the content part or sits inside it, and the footer's submit button points at it with `form="…"`. Leave the CSS alone, unless React users need the wrapped shape (`useFormStatus` only sees a form above it); then as one rule for Card, Dialog, Drawer and Popover.

#### 🟠 Messages is an `<ol>` with no item for lines between bubbles

- Group chats need lines between messages: "Anna added Erik", "Erik left the group", "Renamed to …". Date separators ("Today") are the same kind of thing. `Messages` renders `<ol class="ui-messages" role="list">`, and `Message` is the only item it has.
- Fredahead first put a `<p>` in the list for those lines. Its private thread already had a `<div>` wrapper inside the `<ol>` (for a `bind:this`). Both are invalid list content; neither error shows on screen.
- Workaround: the lines are `<li class="fh-group-line">` with app CSS (centered caption text, `list-style: none`), and the wrapper is gone.
- One more of the same kind came with the chat view: a "new since you last looked" divider above the first unread message (`<li class="fh-new-divider">`, a rule on each side of the text), in app CSS.
- rc.3 ([12625ffc](https://github.com/felix-bohlin/ui/commit/12625ffc)): the Messages page says every child of `Messages` is an `li`, and that `li.ui-divider` holds dates and events. The group chat example has an event line ("Omar added you").
- The typing indicator (corrected on 12 Nov): this entry used to ask for a `MessageTyping` item, and `Message` has had `typing` all along. Fredahead had built its own dots and copied the incoming bubble's surface by hand. It now renders `<Message typing>` (see Worked well). Two things it still adds around it:
  - Who is typing, in words. In a group chat that's "Anna å Erik skriver…", and `typing` puts its default slot in visually hidden text, so the words are a caption of Fredahead's own under the bubble.
  - A status line that is always in the page. The bubble's `role="status"` is added together with its text, which screen readers don't reliably announce (an open `TODO.md` item here). Fredahead keeps the words in its own always-present `role="status"` line and hides the bubble with `aria-hidden`, so nothing is read twice.
- Checked: a plain `li` has no rule, so it renders as unstyled text. `typing` leaves out the `author` header, so there's no visible place for who is typing. The live region is an open `TODO.md` item.
- Suggestion: no new item class. Style a plain `li` in `.ui-messages` as the note (centered, caption size, muted). Then `li.ui-message` is a bubble, `li.ui-divider` a ruled label (dates, "new since you last looked") and any other `li` a line between bubbles. For `typing`, render the `author` header on the typing bubble too ("Anna å Erik" over the dots), with no new prop. Settle the live region in the `TODO.md` item.

#### 🟠 Filled buttons with dark text drop below AA on hover and press, in OPUI's own themes too (checked on rc.3)

- `--ui-on-primary` (`theme.css`) picks near-black or white text from the resting fill (the switch at luminance y 0.182), so the text keeps 4.5:1 at rest. Hover and pressed then darken the fill by 0.10 and 0.15 L (`--_filled-hover-bg-color` and `--_filled-active-bg-color`, `button.css:41-55`), and the text color stays the same. White text gains contrast as the fill darkens; near-black text loses it.
- Affected range: with near-black text, a primary needs about L 0.67 to 0.70 at rest for hover to keep 4.5:1, and about L 0.72 to 0.75 for pressed (lower for greens, higher for reds and pinks). Every primary between the switch point (about L 0.57 to 0.60) and those values fails, so this isn't an edge case.
- Measured on rc.3 (`dist/opui.css` plus each theme, a filled primary Button, `:hover` and `:active` forced through DevTools, WCAG ratio on the computed colors):

  | Theme                                           | Text | Rest | Hover   | Pressed |
  | ----------------------------------------------- | ---- | ---- | ------- | ------- |
  | bootstrap (light and dark)                      | dark | 4.56 | 2.97 ❌ | 2.40 ❌ |
  | brutalist (light and dark)                      | dark | 6.87 | 4.91    | 3.88 ❌ |
  | default, dark                                   | dark | 8.21 | 5.54    | 4.52    |
  | default light, govuk, m3, shadcn                |      | pass | pass    | pass    |
  | Fredahead, Theme v2 pink `oklch(0.66 0.23 355)` | dark | 5.83 | 4.25 ❌ | 3.39 ❌ |

- Not only filled primary (from a review of this log on 12 Nov, not measured again in Fredahead): tonal, outlined and transparent Buttons also drop under 4.5:1 on hover or pressed in bootstrap, brutalist, govuk and m3, 21 places in all. The default theme passes everywhere.
- Why the tests miss it: `themes.spec.ts` runs axe on the stress pages, and axe only sees the resting state.
- In Fredahead it's brief: no filled primary button opens a popover, so the pressed shade only shows while pressing; hover is the visible one. A filled menu trigger would keep the pressed shade for as long as its menu is open.
- Repro: `<button class="ui-button ui-filled ui-primary" type="button">Save</button>` with `themes/bootstrap.css`, then hover it (or force `:hover` and `:active` in DevTools).
- Workaround: none in Fredahead (left for the OPUI fix).
- Checked: the table reproduces exactly with a real hover and press. Both fixes were tried on every theme and on sources from L 0.2 to 0.98. Text picked from each state's fill keeps 4.5:1 everywhere and changes pixels only where it fails today. Shading away from the text passes too, but makes hover invisible at the ends (a yellow at L 0.90 moves to 0.898).
- Suggestion:
  - Filled: pick each state's text from that state's fill with the `--ui-on-primary` switch, as private inputs (`--_filled-hover-text-color`, `--_filled-active-text-color`), so a theme with an on-color of its own can set them. It holds for any fill, in `shade` and `layer` alike, and becomes `contrast-color()` later.
  - Tonal, outlined and transparent: the text can't flip there, so those are the theme's alphas and shades to fix (brutalist's 25% pressed layer, bootstrap's `shade-all`), once a test shows them.
  - Test: every Button variant and color at rest, hover and pressed, in every theme and scheme, plus a few sources between L 0.55 and 0.75, with real pointer input as in `hover.spec.ts`. It fails in 21 places today.

#### 🟠 Bottom-sheet Drawers can't be swiped down to close

- Fredahead's [phone plan](https://github.com/felix-bohlin/fredahead/blob/main/docs/plan.md#phone-plan-12-nov-review) (from a UX review on 12 Nov) moves more into `side="block-end"` Drawers on phones: the account items, the post composer, a chat message's actions, "who reacted" and the Megafonen shoutbox. On a phone people close a sheet by dragging it down, and there's nothing to grab: closing takes the close button or a tap on the backdrop.
- Workaround: none, on purpose. Fredahead doesn't add a gesture of its own; its sheets get it when Drawer does.
- Checked: confirmed: no gesture code. Not tried on a device.
- Suggestion: treat the swipe as one more close request, not a new option. It works where `closedby` allows closing and does nothing with `closedby="none"`, and it closes through `requestClose()`, so a `cancel` listener can still stop it. The grab handle is a CSS pseudo-element, not a part: the close button stays the accessible control. Block sides only. A feature for after 6.0, to try on real phones first.

#### 🟠 No full-screen photo viewer: Carousel always crops, and Dialog has no full-screen variant

- Tapping a photo in a Fredahead post opens `/photos/<id>`, a separate page with no way to swipe to the post's next photo. On phones people expect a full-screen viewer: the post's photos in a swipeable row, whole (not cropped), closed with a swipe down or ✕.
- OPUI has the parts but not the fit. Carousel sets `object-fit: cover` with `--_media-aspect-ratio`, so a mix of portrait and landscape photos gets cropped. Dialog's only size input is `--_max-inline-size`, so it can't fill the screen without overriding its outputs.
- Workaround: none, on purpose. The viewer waits for this (phase 2 of the plan).
- Checked: Carousel's `cover` is hard-coded, but a `block-end` Drawer with `--_block-size: 100dvb` already fills the screen.
- Suggestion: a `--_media-fit` input on Carousel (default `cover`) next to `--_media-aspect-ratio`, and a Lightbox block built from a full-height `block-end` Drawer and that Carousel, opening at a photo through its `#id`. Swipe down comes with the Drawer entry above. A full-screen Dialog modifier only if the block shows that the Drawer falls short.

#### 🟠 Nothing reads the safe areas, so `viewport-fit=cover` puts sheets and toasts under the home indicator

- An installed iPhone app looks best edge to edge (`viewport-fit=cover`), with the page color behind the status bar and the home indicator. Then every surface pinned to an edge has to keep its content out of `env(safe-area-inset-*)`. In rc.3 nothing in OPUI does: a `block-end` Drawer's last row and a Toaster at the block end would sit under the home indicator, a `block-start` Drawer under the notch, and side Drawers under the notch on a phone held sideways. Found building Fredahead's phone tab bar on 12 Nov; reasoned from the CSS, not checked on a device yet.
- Workaround: none, on purpose. Fredahead keeps `viewport-fit=auto`, where iOS keeps fixed bars and sheets out of those areas itself (the strip under its tab bar shows the page color, not the bar's).
- Checked: confirmed: nothing reads `env(safe-area-inset-*)`. The insets are 0 without `viewport-fit=cover`, so reading them costs nothing elsewhere, and Chromium can emulate them in a test (`Emulation.setSafeAreaInsetsOverride`, tried).
- Suggestion: four logical tokens on `html` (`--ui-safe-area-block-start`, `-block-end`, `-inline-start`, `-inline-end`), mapped from `env()` in one place with the inline pair swapped under `:dir(rtl)`, so components read roles and an app can override them. Drawer adds them as padding on its root, on each side that touches the screen edge, and the Toaster adds them to its insets. An e2e check with emulated insets, and `viewport-fit=cover` on the App shell page.

#### ⚪ Card (and the other Svelte components) can't hand back their element

- Editing a post in place (the card swaps its text for a Textarea, then back) needed the card's element to move focus into the field and back to the Edit button. The Svelte `Card` spreads rest props onto its element but has no bindable `ref` (or `element`), so `bind:ref={card}` doesn't exist.
- Same for `Dialog`: the chat view's new-chat dialog moves focus between its two views and closes itself, and finds its `<dialog>` with `document.getElementById`.
- Workaround: look the element up by its id (`document.getElementById("s-<id>")`).
- Checked: React 19 `ref` and Vue `$el` reach the root. Svelte attachments do only where the component spreads `rest` itself: `defined()` uses `Object.entries` (confirmed in `attrs.ts`), which drops their symbol keys in 28 components, as the last bullet says. No guide covers any of this.
- Suggestion: no `ref` prop: it would be a Svelte-only prop on some fifty compiled components for something the framework now does. Fix `defined()` as below, then a "Reaching the element" section in the Getting started pages and a contract test that each framework's way hands back the element the rest props land on.
- Not every component passes them on, though. The 28 Svelte components that spread `defined(rest)` (`components/attrs.ts`; Messages and List among them) drop attachments: `defined()` rebuilds the props with `Object.entries`, which skips symbol keys, and `{@attach}` props are symbol-keyed. Card spreads `rest` directly, so it's fine. Fredahead's long-press handler for chat bubbles (12 Nov) sits on a wrapper `<div>` around `Messages` for that reason. Suggestion: keep symbol keys in `defined()` (e.g. iterate `Reflect.ownKeys`), with a test that an attachment reaches each component's root.

#### ⚪ Avatar's prop unions make an optional photo awkward

- `src` is typed as "`src` and `alt` together, or neither", and as a link or button. So `src={maybeUrl}` (string or undefined) is a type error, and each combination of link/button × photo/initials needs its own `{#if}` branch: four branches in a `UserAvatar` wrapper and two for the header's button avatar.
- Workaround: the branches.
- Checked: confirmed in `Avatar/types.ts`.
- Suggestion: covered by the `label` prop in the Avatar entry above: `src?: string` falling back to the children, and `label` as the one name. Decided with it on 12 Nov.

#### ⚪ AvatarGroup can't be decorative

- Fredahead's poll results put the faces of the friends who picked an option next to its bar. The option's visually hidden text already names them ("Dina polare som valde den: Anna och Erik."), so the faces are decorative. AvatarGroup always renders `role="group"`, and its Astro, React and Svelte types require `aria-label` or `aria-labelledby`, so hiding it takes a throwaway name (`aria-label="" aria-hidden="true"`).
- Workaround: the group's markup by hand, `<div class="ui-avatar-group" aria-hidden="true">`, with Fredahead's avatars and a tonal `+2` Avatar for the rest (the docs' Overflow example, as a `div` since nothing in a hidden group may be focusable).
- Checked: confirmed: `AvatarGroupProps` is `{ "aria-label": string } | { "aria-labelledby": string }` (`components/Avatar/types.ts:33-35`), and tsc rejects `aria-hidden` alone against the Svelte types. `<AvatarGroup aria-label="" aria-hidden="true">` compiles and works, hence the rewording. In Chromium, `role="group" aria-hidden="true"` and a role-less `aria-hidden="true"` are both ignored and look the same, so the role doesn't matter. No decision covers a hidden group: TODO.md:69-78 required the name so screen readers don't "hear an anonymous group", and a hidden one isn't heard.
- Suggestion: add `| { "aria-hidden": true | "true" }` to `AvatarGroupProps` and keep `role="group"` (Vue already passes dashed attributes through). In `components/AGENTS.md`, the AvatarGroup API's `aria-label` row and the Grouped docs section: "or `aria-hidden="true"` when text next to it already names the people; a hidden group holds no link or button avatars", the Avatar rule from TODO.md:638-642 applied to the group. A button avatar in a hidden group still takes Tab focus in the repro.

#### ⚪ Menu can't show a pressed or checked item

- The account menu has a language picker: "Svenska" and "English" as submit buttons (`type`, `form`, `name` and `value` passed through `items`, which worked nicely). rc.2 had no way to show which language is active: `aria-current` on the item wasn't styled, and there's no `menuitemradio` / `menuitemcheckbox` kind of item.
- rc.3 ([cd8af3ad](https://github.com/felix-bohlin/ui/commit/cd8af3ad)): List and Menu rows with any `aria-current` other than `"false"` look current, and the Menu page has a Current item example, a language picker with `aria-current="true"`.
- The same menu now also holds the light/dark toggle (moved out of the header, 11 Nov): a submit item with `"aria-pressed": "true" | "false"` pointing at a hidden `/scheme` form, so it still works without JavaScript. Passing `aria-pressed` through `items` works, but it isn't styled either, so "Dark mode" looks the same on and off.
- Workaround: for the toggle, app CSS adds a tick: `#fh-account-menu [aria-pressed="true"] .ui-text p::after { content: " ✓" }`. The language items still look the same until they move to `aria-current="true"`.
- Checked: `aria-pressed` is valid on a button and unstyled. `aria-checked` isn't valid on a button or a link; the Checkable example covers real checkboxes.
- Suggestion: style `[aria-pressed="true"]` items with the check mark Checkbox draws, at the end of the row. Don't style `aria-checked`, and don't add item keys: the attribute already passes through `items`.
- The current row in brutalist (12 Nov phone review): `--ui-selected` is the full `--ui-primary` there, so the current language is a solid primary bar, which reads as hovered or pressed more than "this one", and the start-edge bar doesn't stand out against it. A check mark would read better.

#### ⚪ No compact layout for a one-field form

- A wall composer or an "invite someone" form is a single field plus a submit button. In `.ui-form` the gap between them is `--ui-space-8` (sized for long forms), and the button stretches to full width, so the button looks detached from its field.
- Workaround: an app class that sets `gap: var(--ui-space-3)` and `justify-self: end` on the last button.
- Checked: confirmed (a `--ui-space-8` gap, plus `--ui-space-4` above a buttons-only FieldGroup). `dense` is the naming model's word for it.
- Suggestion: `dense` on Form (`.ui-form.ui-dense`): a `--ui-space-3` gap and no extra margin above the actions, with a composer example (a Textarea and its button in a FieldGroup).

#### ⚪ No stacked (icon over label) Button for a row of shortcuts on phones

- The owner's shortcuts on a profile ("✏️ Redigera profil", "🎨 Pimpa profilen", "📖 Gästboken") as small outlined pill Buttons in a `.ui-layout-row` wrapped raggedly on a phone: two on one line, one alone below, under a status field and its button. It read as a messy pile of pills. A visitor's buttons on the same profile (friend, message, bästis, unfriend, mixed with status text) had the same problem.
- Workaround (`.fh-profile-tools` / `.fh-profile-tiles` in Fredahead's `app.css`): under 40rem, a grid with `grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr)` so any number of Buttons share the row equally. For the owner's tiles each Button also overrides `flex-direction: column`, `block-size: auto`, `white-space: normal`, `text-align: center`, its padding and a `--ui-radius` corner (a pill radius on a tall button looks like a blob), with the emoji in a bigger `aria-hidden` span. That's a lot of overriding of a component's internals for a common mobile pattern. Buttons that each sit in their own `<form>` (one action per form) also need `form { display: contents }` to take part in the row.
- Checked: confirmed. The naming model already has `orientation` (`.ui-vertical`) and `.ui-stretch`.
- Suggestion: `orientation="vertical"` on Button (`.ui-vertical`: the icon over the label, a wrapping label, `--ui-radius` corners), not a new word like `stacked`. `.ui-stretch` on `.ui-layout-row` for equal widths, and in rows and action areas a `form` that holds a single button gets `display: contents`. The bottom navigation bar below needs the same Button.

#### ⚪ No way to make a Card edge to edge on phones

- On phones the top of a profile should be the page's hero, not a boxed card: full bleed to the screen's edges, no border, radius or shadow, with the cover stripes fading into the surface behind the name. OPUI's Card has `outlined`, `tonal` and `elevated` but nothing that drops the frame below a width, and `.ui-layout-container`'s inline padding has no "break out" helper.
- Workaround (`.fh-profile-card` in an `@container (inline-size < 40rem)` block): `border: 0; border-radius: 0; box-shadow: none` straight on the card (its outputs, since the inputs `--_border-width` and `--_shadow` are set per variant) and `margin-inline: calc(50% - 50cqi)` to reach the edges of the shell's container.
- Checked: partly: app CSS can already set `--_border-width` and `--_shadow` (the variant rules are layered), and `transparent` drops both. Only the radius has no input. `.ui-flush` means gutterless on List and Table.
- Suggestion: a `--ui-card-radius` token (buttons, chips, dialogs, fields and menus have one) read through `--_radius`, so the phone hero is three inputs in a container query. A `.ui-full-bleed` child of `.ui-layout-container` that cancels its inline padding. No frame-dropping modifier: `transparent` is that.

#### ⚪ Progress has one value, so results split in two groups need custom bars

- Fredahead's poll results show two bars per option, like old community polls' "Killar/Tjejer" bars, split by the viewer's friends vs everyone else, each group adding up to 100. OPUI's Progress is one value per bar and is announced as a progress bar, which suits upload progress better than results.
- Workaround (Fredahead's `Poll.svelte`): `aria-hidden` bars in app CSS, and the numbers as visually hidden text per option. Since 12 Nov the post shows one bar per option (app CSS drawn like Progress: its track, outline and radius), and the two-bar split with its legend is in the "Vem röstade vad?" sheet.
- Checked: confirmed: no Meter. Grouped series with a legend are a chart, the parked BarChart ([ui#418](https://github.com/felix-bohlin/ui/issues/418)).
- Suggestion: Meter as a class on the native `<meter>`, sharing Progress's track, for one value per bar. That's enough for the one-bar-per-option polls below. Leave grouped series to BarChart.
- Next (12 Nov phone review): two bars per option are a lot to read on a phone (eight bars and twelve percentages for four options). Done the same day without waiting for a Meter: one bar per option with the faces of the friends who picked it, and the split behind "Vem röstade vad?". The bars are still app CSS, so a Meter would replace them as they are.

#### ⚪ Messages can't hide an incoming author visually

- In a 1:1 chat every incoming bubble repeats the other person's name, which the chat's head already shows. OPUI hides the author header visually on outgoing bubbles (keeping it for screen readers), but there's no way to do the same for incoming ones.
- Workaround: none; Fredahead keeps the names until Messages can do it (phase 2 of its phone plan).
- Checked: confirmed. `hideAuthors` isn't available: the naming model allows `hide` only in `hideLabel`. OPUI's own Chat block repeats "Saga" too.
- Suggestion: a `direct` modifier on Messages (`.ui-direct`) for a two-person chat: every author header is visually hidden and kept for screen readers. Use it in the Chat block.

#### ⚪ A long Menu on a phone is a scrolling popover

- Fredahead's account menu has ten items (profile, four settings pages, dark mode, two languages, log out). At 390 × 664 the popover reaches its maximum height, and "Logga ut" is only reachable by scrolling inside it. On phones a list like this is usually a bottom sheet.
- Workaround: none needed. Fredahead's phone plan moves those items into a Drawer of its own on phones ("Du", with a Switch and a ToggleGroup), which is a different design rather than a fix.
- Checked: by design (capped at `60dvb`, scrolls). What's missing is a sign of more below: Dialog content has scroll shadows, Menu has none.
- Suggestion: the same scroll shadows on a Menu that overflows, and a line on the Menu page on when a Drawer fits better. No sheet mode: Fredahead's own answer was a different design.

#### ⚪ Toaster has one inset for both axes, so toasts can't clear a bottom bar

- With a bottom tab bar on phones, toasts at the block end need to sit above the bar. Toaster's position input is one `--_inset`, used on the block and inline axes alike, so raising it by the bar's height (4rem) also takes 4rem off each side of every toast.
- Workaround: Fredahead shows toasts at `side="block-start"` below 56rem, where the tab bar is (12 Nov).
- Checked: confirmed in `toaster.css`.
- Suggestion: as written: `--_inset-block` and `--_inset-inline`, both defaulting to `--_inset`, with the width reading the inline one. If the safe-area entry lands, the block inset adds that token.

#### ⚪ Button is only round when its one child is an `<svg>`

- Icon-only Buttons get the round shape through `:has(> svg:only-child)`. An emoji icon, or an SVG with visually hidden text beside it (a common way to name an icon button without `aria-label`), makes it a padded pill. Fredahead's phone header 📣 started as an emoji with a `.ui-sr-only` name and came out as a wide pill (12 Nov).
- Workaround: an SVG icon, with `aria-label` on the Button.
- Checked: partly: roundness is `round`; what depends on the lone `svg` is the square size. Measured: a lone SVG is 40 × 40, an SVG plus `.ui-sr-only` text 45 × 40, an `aria-hidden` emoji plus hidden text 48 × 40.
- Suggestion: widen the detection instead of adding a switch: a Button is icon-only when every child is an `svg`, an `[aria-hidden="true"]` element or `.ui-sr-only` text (tried: all three come out 40 × 40). Hidden text is a good way to name an icon button, so it shouldn't change the shape.
- Fredahead's post composer hit it too (12 Nov): its 📷 and 📊 tools were `aria-hidden` emoji Buttons, a pill each, and on a 375px phone that left the field too narrow for "Vad händer, Felix?", whose second line was cut off. They're SVG icons now, inside the field's `end` part (see the entry on buttons in a field's parts).

#### ⚪ Textarea's three-line minimum has no input

- A one-line reply box that grows (comments, both chats, the messages panel) is a plain Textarea, since `field-sizing: content` is on by default. But `textarea.css` sets `min-block-size` to three lines plus padding directly, while the maximum is the `--_max-block-size` input. From the reply-box line under Worked well.
- Workaround: Fredahead sets a one-line `min-block-size` on the `textarea` in app CSS.
- Checked: confirmed: `textarea.css:9` sets the minimum (padding plus `3lh`) with no input, while the maximum reads `--_max-block-size`. An empty Textarea measures 76px, and `rows` changes nothing (`rows="1"`, `rows="6"` and none are all 76px), since `field-sizing: content` drops it. So the library's own `rows={4}` and `rows="3"` examples do nothing either.
- Suggestion: let the minimum follow the `rows` attribute instead of adding an input: `min-block-size: calc(var(--_field-padding-block-fit) * 2 + attr(rows type(<number>), 3) * 1lh)`, the typed `attr()` that `rating.css` and `progress.css` already use, with today's line as the fallback. Tried: no `rows` stays 76px, `rows="1"` is a 40px field that grows with the text, and `rows="6"` is 138px. The default stays three lines, so the CHANGELOG's "minimum height is three lines" holds. A `--_min-block-size` input also works, but a composer would have to read the padding output to use it.
- Also found: at one line, a Button in the Textarea's `end` part makes the field 48px, not 40px, because `.ui-end` keeps `padding-block: var(--_field-padding-block-fit)` around the 30px button (`text-field.css:182-186`). `padding-block: var(--ui-space-1)` on a Textarea's `.ui-end:has(> .ui-button)` gives 40px. Measured with plain markup, not in Fredahead.

#### ⚪ List components always render a `<ul>`, so a ranking can't be an `<ol>`

- Fredahead's leaderboard (12 Nov) is a ranked List: a podium, then rows with a place number. The order is the content, so it's an ordered list. The Svelte `List` (and the others) renders `<ul role="list">` with no `as`, while `list.css` styles `.ui-list` on any element.
- Workaround: the place is written in each row ("Plats 4" for screen readers), in a `<ul>`.
- Checked: partly: `List` renders only `<ul role="list">` with no `as`, but a ranking can already be an `<ol>`: `list.css` selects `.ui-list` on any element, and `ListItem` needs no `List`. In Chromium, `ol.ui-list` and `ul.ui-list` differ in 0 of 753 computed properties, and both are a list of items with no marker (`list-style: none`), so the `<ol>` announces nothing new. Fredahead's ranks tie (4, 4, 6), and `value` on a link `ListItem` lands on the `<a>`, so the place stays written in each row either way.
- Suggestion: say on the List page that the classes work on an `<ol>` with `role="list"` kept (the API's selector row says `ul.ui-list`). If a prop is wanted, it's `as?: "ol" | "ul"` on List, switching the root like Card's `as`, with `start` and `reversed` typed on the `ol` branch. ListItem's `as` picks the inner link or button, so it isn't the precedent. In Fredahead: a hand-written `<ol class="ui-list ui-bordered" role="list" start="4">` around the same ListItems.

#### ⚪ ControlGroup: a Textarea that grows keeps a square top-end corner

- Fredahead's post composer was a ControlGroup for a while: the Textarea with two icon Buttons (12 Nov). On one line it's one tidy control. Once the field grows with the text, the group aligns the Buttons to its bottom edge (`align-items: end`), but every control except the last still gets `--_start-end-radius: 0` and `--_end-end-radius: 0`. So the field's top-end corner is square, with nothing beside it.
- Workaround: the composer moved its buttons into the field's `end` part (next entry), where they sit by the first line and the field keeps its corners.
- Checked: OPUI's CHANGELOG says the group "squares the corners they share" and that "the controls line up at the bottom", so a field taller than its buttons doesn't share its top-end corner, yet it's squared. There's no clean fix in a horizontal group: rounding only the unshared corner leaves an L-shaped notch where the buttons meet the field, and stretching the buttons to the field's height makes tall slabs. OPUI's own Chat block doesn't join its buttons to the Textarea either. In a vertical group it works (the only Textarea example): the button spans the field's whole bottom edge, so that edge really is shared.
- Suggestion: drop Textarea from horizontal groups (keep it in `.ui-vertical`), and say on the ControlGroup page that tools for a multi-line field go in the field's own `end` part, or beside it as in the Chat block.

#### ⚪ A button in a named field's `start` or `end` part lands inside its `<label>` and in its name

- The composer's 📷 and 📊 went into the Textarea's `end` part (12 Nov), which OPUI styles for buttons: `.ui-field > .ui-end:has(> .ui-button)` sizes them, and in a Textarea the part sits by the first line. But with a `label` the root is a `<label>`, so the buttons are inside it (a label may not hold other labelable elements), and `end` is in the field's `aria-labelledby`, so their names join the field's ("Vad händer, Anna? Foton Omröstning"). The TextField page says the same about its own button: `passwordToggle` swaps the root for `<opui-text-field>` with a `<label for>` "since a button inside a `<label>` would join the field's name", but only for that button. The `top` and `bottom` parts are no way out: they're in the field's `aria-describedby`.
- Workaround: the field has no `label`; it's named with `aria-label`, which gives a `<div>` root and leaves `end` out of the name, as in OPUI's Chat block. A visible label isn't possible that way.
- Checked: confirmed: in Chromium, the markup `Textarea` renders for a `label` and an `end` part with two buttons names the textarea "Vad händer, Anna? Foton Omröstning" and puts three labelable elements in the `<label>`. Buttons in `bottom` become its description. Two things each cause the joined name on their own: the wrapping `<label>`, and `end` in `aria-labelledby`. One statement above is wrong: a visible label is possible without `label`, as your own `<label class="ui-label" for>` in the default slot, which the grid places in the label's row at the same size (it follows the control in the DOM).
- Suggestion: `as="div"` on TextField, Textarea and Select, taking the branch `passwordToggle` already has: a `div` root, `<label class="ui-label" for>` with a generated id, and no generated `aria-labelledby`, so `start` and `end` leave the name. `as` is the library's word for the root element, and no CSS changes (tried as markup: the name is "Vad händer, Anna?", and the label, field and buttons keep their boxes). Say on the three pages that a button in `start` or `end` needs it. Always rendering `<label for>` isn't the fix: with `end` still in `aria-labelledby` the name stays joined, and taking affixes out of the name reopens the `TODO.md` item "Select: text in the `start` and `end` affixes reaches neither the name nor the description". The cost of the `div` root: a click in the field's box beside the control no longer focuses it.

### Missing components (planned in [ui#441](https://github.com/felix-bohlin/ui/issues/441))

Built in Fredahead under [`src/lib/opui-next/`](https://github.com/felix-bohlin/fredahead/tree/main/src/lib/opui-next) in the upstream shape (Svelte component and types, CSS in `components.extended` with `--_*` inputs). What we learned from each is in a comment on its plan PR: Reactions [ui#422](https://github.com/felix-bohlin/ui/issues/422), Empty [ui#432](https://github.com/felix-bohlin/ui/issues/432), File upload [ui#433](https://github.com/felix-bohlin/ui/issues/433), Pagination [ui#437](https://github.com/felix-bohlin/ui/issues/437), Skeleton [ui#439](https://github.com/felix-bohlin/ui/issues/439), Popover [ui#445](https://github.com/felix-bohlin/ui/issues/445).

- **File upload** ([`components/FileUpload`](https://github.com/felix-bohlin/fredahead/tree/main/src/lib/opui-next/components/FileUpload)):
  - A `<label>` drop zone around a `.ui-sr-only` file input.
  - Previews, with a Skeleton until there is one.
  - OPUI Progress per file, and errors. Errors are announced once, through a single `status` live region, not as an alert per row.
  - It's controlled (`items`, `onselect`, `onremove`) and doesn't upload by itself, so apps can resize first. Remove works at any stage, so the app can cancel an upload.
  - On phones (12 Nov review) it needs a compact layout: a row of square thumbnails with ✕ and an add tile, without the drop zone (you can't drag files on a phone) and without filenames (an iPhone's are IMG_4821). Planned for phase 2 of Fredahead's phone plan, here and in [ui#433](https://github.com/felix-bohlin/ui/issues/433). Checked: switch on the container's width, not on the pointer. An iPad has a coarse pointer and drags files.
- **Empty state** ([`components/EmptyState`](https://github.com/felix-bohlin/fredahead/tree/main/src/lib/opui-next/components/EmptyState)):
  - An icon, a `label` (`labelAs` p/h2–h4; renamed from `title`, which is a native attribute and fails `naming.test.ts`), a line of help and actions, inside a dashed outline.
  - `dense` for cards.
- **Pagination / Load more** ([`components/LoadMore`](https://github.com/felix-bohlin/fredahead/tree/main/src/lib/opui-next/components/LoadMore)):
  - A link to the next cursor page; no JavaScript needed.
  - With `onloadmore`, it's `aria-busy` while loading and announces the result in a status region. Modified clicks (new tab) are left alone.
  - Fredahead now grows the first page through `?pages=N` instead of keeping appended items in component state, so a refresh, Back or a reload keeps them.
- **Skeleton** ([`components/Skeleton`](https://github.com/felix-bohlin/fredahead/tree/main/src/lib/opui-next/components/Skeleton)): `.ui-skeleton` with text lines, circle and rect. It shimmers only without reduced motion and is always `aria-hidden`. The class also works on its own, e.g. behind lazy images.
  - The loading region can't be `aria-busy`, as the Skeleton's notes first said (found on 12 Nov, putting skeleton rows in Fredahead's notifications, messages and reactions lists): `spinner.css` draws OPUI's spinner on any `[aria-busy="true"]` element, so the list gets a spinner before its skeleton rows too. Fredahead pairs the rows with a visually hidden status ("Laddar…") instead. Checked: the Skeleton branch (`claude/fredahead-skeleton`, b5d3db5) gives the same advice ("Mark the region that's loading with `aria-busy` instead"), and its own Basics example shows the result: rendered with rc.3's CSS, the `<div class="ui-layout-row" aria-busy="true">` gets the spinner as its first item, before the skeleton circle. Suggestion: keep `aria-busy` (it's the right state) and leave a region that holds a skeleton out of the spinner selector (`:not(:has(.ui-skeleton))`). Otherwise the page and the examples need a status text instead of `aria-busy`.
- **Reactions** ([`components/Reactions`](https://github.com/felix-bohlin/fredahead/tree/main/src/lib/opui-next/components/Reactions)):
  - A `<form>` of `aria-pressed` submit buttons whose values say what to do (`cake:add` / `cake:remove`, so late or repeated submits are harmless), plus a horizontal Menu picker.
  - The pills are in a labelled `role="group"`. A labelled form would be a landmark per post.
  - Pills are keyed by emoji, not by value. Keying by the value, which flips between add and remove, re-created the button and dropped keyboard focus.
  - Pressed pills use `Highlight` in forced colors.
  - It works without JavaScript (native popover commands and a form post), and apps enhance it. This is the planned replacement for [ui#422](https://github.com/felix-bohlin/ui/issues/422)'s custom element and checkbox approach.
  - On phones (12 Nov review) liking takes two taps: the add button, then 👍. Suggestion: a quick reaction: tap the add button for a default (👍), and hold or right-click for the picker. Planned for phase 2 of Fredahead's phone plan, here and in [ui#422](https://github.com/felix-bohlin/ui/issues/422). Checked: a hold isn't discoverable or reachable from the keyboard. A split button (the default reaction, then a small button for the picker) does it in one tap, without JavaScript.
  - In a chat the pills belong under a bubble, but adding belongs in the long-press sheet Fredahead built on 12 Nov. Reactions always renders its add button, so the bubbles keep it for now. Suggestion: a pills-only option (e.g. `picker={false}`), or the picker as a separate part. Checked: `picker={false}` breaks the naming model (a boolean is off when left out), so make the picker a separate part.
- **Popover** ([`components/Popover`](https://github.com/felix-bohlin/fredahead/tree/main/src/lib/opui-next/components/Popover), backported from [ui#445](https://github.com/felix-bohlin/ui/issues/445)): the header's messages panel, a list of conversations that opens one in place (Message bubbles, a reply Textarea, Back and "open the whole chat"). Before [ui#445](https://github.com/felix-bohlin/ui/issues/445) it was a `<div popover role="dialog">` borrowing `.ui-menu`, which worked because `menu.css` uses `:where(.ui-menu)`. Notes from the backport, each detailed with a CSS or JS proposal checked in Chromium in [a comment on ui#445](https://github.com/felix-bohlin/ui/pull/445#issuecomment-6802233530):
  - rc.3 has the shared surface rules in `menu.css`, so the backported `popover.css` copies them under `:where(.ui-popover)` alone, plus the header, content and footer rules [ui#445](https://github.com/felix-bohlin/ui/issues/445) adds to `card.css`.
  - Two views in one popover work well with `PopoverTitle`: the title is "Meddelanden" on the list and the person's name in a thread, so the dialog's name follows the view with no extra code.
  - A `List` straight in the popover (edge to edge, as the API suggests) doesn't scroll on its own: the popover itself scrolls, and the header and footer scroll away with the rows. Proposal: content between the parts gets `min-block-size: 0; overflow-block: auto`, guarded by `:has(> .ui-header, > .ui-footer)`.
  - A scrolling `PopoverContent` also needs to be positioned, or visually hidden text inside it (Message's hidden author names) makes the popover scroll as a whole anyway. See the visually hidden text entry above.
  - `PopoverContent` doesn't fill a popover with a set height (a multi-view popover pinned so it doesn't jump), so the footer floats. Proposal: `flex: 1 1 auto`, as Drawer does.
  - A form with a field in `PopoverFooter` stays as narrow as its content. Proposal: `flex: 1 1 100%` on footer forms that `:has()` a field, so button-only forms (Delete) don't stretch; or a docs example.
  - rc.3's `close-on-navigate.js` only closes `.ui-menu`, so Fredahead's `onNavigate` in `AppShell.svelte` closes the popover. See also the `closeOnNavigate` entry above.
- **Combobox**: after launch. Fredahead's @mention autocomplete ([`src/lib/client/mention-autocomplete.ts`](https://github.com/felix-bohlin/fredahead/blob/main/src/lib/client/mention-autocomplete.ts)) is the use case, and it showed what an upstream Combobox needs:
  - It must attach to a Textarea as well as a TextField, and suggest for the word at the caret, not for the whole value.
  - Focus stays in the field (`aria-activedescendant`, options picked on `pointerdown`).
  - VoiceOver and JAWS often ignore `aria-activedescendant` on a plain text field (`role="combobox"` isn't allowed on a `<textarea>`), so the highlighted option is also written to a status region ("Anna Andersson, @anna, 2 av 3").
  - Escape closes only the list, not a Drawer around it. Tab moves on rather than choosing.
  - The list has to live inside the field's form. A popover outside an open modal Drawer is inert, and inside the field's `<label>` its options would become part of the field's name.

Also missing and built on the app side:

- relative time (not planned upstream)
- icons (a tiny inline-SVG set for now)
- arrow key navigation in Menu (already planned in `TODO.md` under Future plans: the `focusgroup` attribute with one shared fallback, and `role="menu"` only where the keys work)
- horizontal Menu and the Message actions slot ([ui#422](https://github.com/felix-bohlin/ui/issues/422), not in 6.0). The horizontal Menu is backported as `.ui-horizontal` CSS. On phones, a message's actions belong behind a long press (a sheet with the reactions and the actions), not in a row under every bubble; Fredahead's phone plan does that with a Drawer.
- a chat layout: the inbox beside the open conversation, the thread scrolling between a pinned head and a pinned reply box, one pane at a time on phones, and a sticky "3 new messages ↓" button while you read further up. Fredahead's chat view ([`src/routes/(chat)/+layout.svelte`](<https://github.com/felix-bohlin/fredahead/blob/main/src/routes/(chat)/+layout.svelte>), [`ChatPane.svelte`](https://github.com/felix-bohlin/fredahead/blob/main/src/lib/components/ChatPane.svelte)) is a few hundred lines of app CSS and script around Messages. Corrected on 12 Nov: OPUI already has a Chat block (`src/blocks/chat.html`: the sidebar, a thread with `li.ui-divider` and a typing bubble, the composer), so the ask is to extend it, not to add one. What Fredahead's view has that the block doesn't: the thread as the only scrolling box (`min-block-size: 0` on the flex chain, and positioned, see the visually hidden text entry; the block has no scrolling box of its own), scrolling to the newest only while the reader is at the bottom, the "new messages" button, and one pane at a time on phones. Two phone lessons from the 12 Nov review: hide the app's own header in an open conversation, and size the thread from `visualViewport` (with `interactive-widget=resizes-content` for Android), because iOS doesn't shrink `dvb` for the keyboard (reasoned from the CSS; to check on a device).
- a bottom navigation bar for phones (Fredahead's phone plan, 12 Nov): Hem · Medlemmar · ＋ · Snack · Notiser with unread Badges, built from OPUI parts the way the App shell block's sidebar is, with `viewport-fit=cover` and `env(safe-area-inset-bottom)` once OPUI's edge surfaces handle safe areas (see the safe-area entry above; Fredahead keeps `viewport-fit=auto` until then). Worth a phone variant of the App shell block. Checked: its tabs are the vertical Button from the stacked Button entry, and the bar needs the safe-area tokens from the safe areas entry.

## Worked well (for balance)

- Drawer with `command="show-modal"`, Avatar as a `command="toggle-popover"` trigger for a Menu, ListItem `start` snippets with `aria-current` for navigation, Copy around a readonly TextField, Select with `items`, and OneTimeCode with `alphanumeric grouped` all worked first try in SvelteKit 3 with no JavaScript of our own.
- Textarea `characterCount` with a localized `characterCountLabel` needed no custom CSS.
- A plain Textarea with `rows={1}` is a one-line reply box that grows as you write (comments, both chats, the messages panel): `field-sizing: content` is on by default, and the app only sets a one-line `min-block-size` and `resize: none`.
- `Message typing` replaced Fredahead's hand-built typing dots: the bubble gets the thread's surface, border and shadow from the same rules as every other bubble, and the dots stop under reduced motion with no CSS of ours.
- Card with a leading `<img>` and `.ui-card-link` made album cards (cover, title, whole card clickable) with no extra CSS. Accordion for an album's settings, and `.ui-sr-only` for the file input, also just worked.
- Toaster: one `<Toaster>` in the root layout plus `toast.success()` after form actions replaced every inline "Saved!" callout. It picked up the theme's hard borders and shadows untouched.
- Menu items as submit buttons (`type`, `name`, `value` through `items`) inside a form: the emoji picker works without any JavaScript, with the browser's own popover commands.
- A "…" Menu per post card (`align="end"`, a transparent icon Button with `command="toggle-popover"` in the CardHeader, a `critical` Delete item) needed no menu CSS; `onclick` passes straight through `items`.
- An axe pass (WCAG 2.1 A/AA, serious and critical) over nine pages in light and dark found only one app-side problem (an orange wordmark), nothing in OPUI's components.
- Messages and Message (outgoing, `newAuthor`, `time`, a `bottom` snippet for reactions) made the private message thread with almost no CSS, and group chats reused it with only an `author` per bubble. OPUI already hides the author header on outgoing bubbles visually while keeping it for screen readers, so "Du" as your own author name costs nothing on screen.
- Messages and Message also dropped straight into a 24rem popover (the header's messages panel) with no size tweaks: the 85% bubble cap scales with the panel.
- Drawer with `side="block-end"` turned the mobile shoutbox into a bottom sheet with no extra CSS, and its rest props passed `onclose` straight through.
- Drawer with `side="inline-end"` made the chat view's details panels (a group's members, rename, add people and leave; a person's profile link) with no extra CSS, and forms with `use:enhance` inside it just work. The group chat's settings moved there from an Accordion under the thread.
- ListItem `href` + `aria-current="page"` marks the open conversation in the chat view's inbox, and the `end` snippet took a time, an unread count and a dot with no layout CSS beyond a gap. The axe pass on the chat view (light and dark, with the drawer open) found nothing.
- Checkbox in a scrolling grid of people (group chat members) and Fieldset/FieldLegend/FieldDescription for the group form and the admin's birthday fields needed no custom CSS beyond the grid.
- The whole app, run on an iPhone 15 (WebKit) and a Pixel 7 in Playwright, has no sideways scrolling on any main page.
- The profile editor moved from a settings page into the profile card itself (TextField, Textarea with `characterCount`, Fieldset with two Selects, the FileUpload) with no CSS changes: the form fills the card at any width.
- A whole second site style (Fredahead's "Portalen") was almost all tokens: OPUI's Buttons, Cards, fields, Selects, Drawer, Menu and Toaster went square with a bevel through `--ui-radius`, `--ui-border-width`, `--ui-shadow-*` and `--ui-button-hover-translate`, with no component CSS. (Making the two styles coexist is the open Theming entry above.)
- Busy states (12 Nov): OPUI draws a spinner on anything `aria-busy`, Buttons included. So marking the button that sent a form `aria-busy` (after 200 ms, in Fredahead's one submit helper) gave every enhanced form a spinner, with no CSS. An indeterminate `Progress` pinned to the top made the page-change bar with positioning only.
- A Textarea's `end` part took the post composer's two icon Buttons with no CSS: OPUI sizes them as affix buttons and keeps them by the first line while the text wraps beside them (with the field named by `aria-label`, see the entry on buttons in a field's parts).

## Resolved

- ~~🔴 rc.2 isn't on npm and `next` (rc.1) breaks SvelteKit builds.~~ rc.2 is published to `next` (10 Nov). It's byte for byte identical to the tarball packed from [ui#400](https://github.com/felix-bohlin/ui/issues/400), so Fredahead now uses it from npm.
- ~~🟠 TextField and Textarea put the hint and error text in the input's accessible name.~~ Fixed in rc.3 ([16fcdded](https://github.com/felix-bohlin/ui/commit/16fcdded)): a labelled field is named from its label alone (`aria-labelledby`) and described by the hint and error (`aria-describedby`). Fredahead's tests now find the username field with `getByLabel("Användarnamn", { exact: true })` (felix-bohlin/fredahead#27).
- ~~🟠 Any Button followed by an open popover looks pressed.~~ Fixed in rc.3 ([7cc5b0c8](https://github.com/felix-bohlin/ui/commit/7cc5b0c8)): the pressed look only applies to `[commandfor]` and `[popovertarget]` buttons next to the popover they open, never next to a tooltip. Fredahead drops the `display: contents` wrapper around its @mention list (felix-bohlin/fredahead#27). The contrast half of that entry is its own open entry above.
- ~~🟠 A Badge on a filled Avatar has no contrast.~~ Fixed in rc.3: the indicator border defaults to `--ui-surface`, a cut-out ring. Fredahead keeps its `.fh-crown` override for its look (a round sticker in the surface color with the ink border), not as a workaround.
- ~~🟠 Fields are 14px on touch screens under the brutalist, m3 and shadcn themes, so iOS Safari zooms in on focus.~~ Fixed in rc.3: `css/compat/text-field.css` keeps every TextField, Textarea, Select and NumberField at `max(16px, var(--ui-font-size-control))` on iPhone and iPad. Fredahead dropped its own rule (felix-bohlin/fredahead@9652175).
- ~~🔴 rc.3's first publish failed: a disabled NumberField hydrated with a mismatch in Nuxt.~~ `<opui-number-field>` disabled the step buttons before Vue hydrated, and Vue's SSR markup had them enabled. Fixed before the publish ([82efdc78](https://github.com/felix-bohlin/ui/commit/82efdc78)): `disabled` is a NumberField prop, and the buttons render disabled. The rc.3 tag was moved to that commit, since the first run never reached npm.
- ~~🟠 Toasts from inside a modal Drawer or Dialog aren't announced.~~ Fixed in rc.3 ([cca2cffc](https://github.com/felix-bohlin/ui/commit/cca2cffc)): `toast()` already shows the toast in a Toaster inside the open modal dialog when there is one. The Toast page now has an In a dialog section and example, and `<opui-toaster>` warns in the console when it shows a toast while a modal dialog it isn't inside is open.
- ~~🟠 `build.cssTarget` isn't in the Svelte or SvelteKit quick start.~~ Fixed in rc.3 ([6d81d6dd](https://github.com/felix-bohlin/ui/commit/6d81d6dd)): the React, Svelte and Vue Getting started pages have a Builds section with the README's `vite.config` block (and `next.config` on the React page), read from the README so they can't drift apart. The SvelteKit and Vite Svelte test apps also build with that setting.
- ~~⚪ Carousel selectors print lightningcss warnings on every Vite build.~~ Documented in rc.3 ([6d81d6dd](https://github.com/felix-bohlin/ui/commit/6d81d6dd)): the same Builds section says the warnings are harmless and the rules stay in the output. The package can't silence them, since they come from Vite's own lightningcss pass.
- ~~⚪ DrawerHeader's close label defaults to English.~~ Documented in rc.3 ([e844b6ac](https://github.com/felix-bohlin/ui/commit/e844b6ac)): the Accessibility guide's Built-in labels section lists every English default (component props, custom element attributes and the Carousel's CSS labels), a unit test fails on a default missing from it, and the Drawer page's close button note links to it. There's no dev warning: most of these labels render on the server, where there's no `<html lang>` to compare with.
- ~~⚪ Toaster has no limit on visible toasts.~~ Fixed in rc.3 ([1e613719](https://github.com/felix-bohlin/ui/commit/1e613719)): a Toaster shows at most three toasts (`limit`, as a prop and an attribute) and dismisses the oldest past it, skipping one that holds focus. Collapsing identical messages into one is left for later.
- ~~🟠 Example themes pin blue, so `--ui-palette-source` alone doesn't recolor.~~ Fixed in rc.3 ([bfa887e0](https://github.com/felix-bohlin/ui/commit/bfa887e0)): bootstrap, brutalist, govuk and m3 derive the primary source and the surfaces, text, borders and focus rings that carry the brand hue from `--ui-palette-source`, on the page and in a `.ui-palette` scope, with the same colors as before for their own source. shadcn stays black, white and gray. The gray ramp still reads `--ui-gray-hue`, so set it along with the source, as the Customizing guide says. `themes.spec.ts` checks that a `.ui-palette` scope with another source recolors each of the four.
- ~~🟠 Menu link items and Drawer links don't close them on client-side navigation.~~ Fixed in rc.3 ([e20fccaa](https://github.com/felix-bohlin/ui/commit/e20fccaa)): `elements/close-on-navigate.js` hides open Menus, and closes Drawers with `closeOnNavigate`, on the Navigation API's `navigate` event, which client routers fire through `pushState`. It closes on too much for now (the open `closeOnNavigate` entry), and Dialog has no such prop yet (the open Dialog entry).
- ~~🟠 Tabs puts `aria-label` on a plain `<div>`, where it's ignored.~~ Fixed after rc.3 ([da4c3f0e](https://github.com/felix-bohlin/ui/commit/da4c3f0e)), so it ships in the next prerelease: Tabs renders `role="radiogroup"` on its root in every framework, so `aria-label` names the group. The examples dropped their own role.
- ~~🟠 Tabs without panels: the default layout hides the labels.~~ Fixed after rc.3 ([da4c3f0e](https://github.com/felix-bohlin/ui/commit/da4c3f0e)). The cause was `container-type: inline-size` on the tabs, which collapsed them to 0px in a shrink-to-fit parent such as a flex row, with or without panels. `tabs.css` now sets it only on tabs with panels and places each radio in its label's column when there are none, and the Tabs page has a Without panels example. A link mode is left for after 6.0.

## Withdrawn

Entries that didn't hold when a review of this log checked them against the source (12 Nov). Each was tested again in Fredahead on rc.3, and they were Fredahead's mistakes, not OPUI's.

- ~~🟠 `engines.node >= 26.10` forces Node 26 on every consumer.~~ It doesn't force anything: with npm and pnpm defaults an older Node gets a warning, and it's an error only under Yarn 1 or `engine-strict`. Fredahead installs, builds and passes all of its tests (402 unit and integration, 54 end to end) on Node 22.23 with rc.3. Node 26 everywhere is a decision in OPUI's own checklist, and Fredahead follows it by choice (`.node-version`, CI), which its README now says.
- ~~⚪ Textarea `autoFit` also shrinks the field's width.~~ It works as documented: a Textarea always grows in height, and `autoFit` is the width fit ("Lets the width follow the content and allows resizing in both directions"). Fredahead used the wrong prop and then undid it in CSS. Its four Textareas dropped `autoFit` and that CSS, and measure the same as before (a 274px field in a 358px row on a phone, 40px tall growing to 88px over four lines).
- ~~⚪ ListItem with `href` sends rest props to the `<a>`, so `hidden` leaves an empty row.~~ Not reproduced. In the new-chat dialog's List, `hidden` on a row's link takes its `<li>` from 51px to 0 and the list from 117px to 66px. What's left is an empty `li` in the accessibility tree, so Fredahead keeps filtering in the `{#each}`. Where rest props land for each ListItem shape could still be a line in the docs.
- ~~`MessageTyping` is missing~~ (the last line of the Messages entry). `Message` has `typing`, and Fredahead uses it now. What it still adds around it is in that entry.
