/**
 * On a phone. Runs in the "phone" project (Pixel 7, Chromium) and, in CI,
 * "iphone" (iPhone 15, WebKit, which isn't installed in every dev sandbox).
 * Uses the `page` fixture so the device emulation applies.
 */
import { expect, type Page, type TestInfo } from "@playwright/test"
import { test } from "./fixtures.ts"
import { adminLink, toast, visit } from "./helpers.ts"

const PAGES = [
  "/",
  "/messages",
  "/members",
  "/notifications",
  "/groups/new",
  "/settings/account",
  "/leaderboard",
]

/** Logs a fresh member in on this project's phone; returns their name and first name. */
async function phoneLogin(
  page: Page,
  info: TestInfo,
  prefix: string,
  names: { iphone: string; phone: string },
) {
  const username = `${prefix}_${info.project.name}`.slice(0, 20)
  const name = info.project.name === "iphone" ? names.iphone : names.phone
  await page.goto(adminLink(username, name))
  await page.getByRole("button", { name: `Logga in som ${name}` }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  return { name, first: name.split(" ")[0] }
}

test("the tab bar, the Du sheet, and a post with a reaction", async ({
  page,
}, info) => {
  const { name, first } = await phoneLogin(page, info, "mob", {
    iphone: "Iris Ifon",
    phone: "Pia Pixel",
  })

  // The main places are a tab bar at the bottom, in thumb reach.
  await visit(page, "/")
  const tabs = page.getByRole("navigation", { name: "Huvudmeny" })
  await expect(tabs).toBeVisible()
  await expect(tabs).toHaveCSS("position", "fixed")
  await tabs.getByRole("link", { name: /Snack/ }).click()
  await expect(page).toHaveURL("/messages")
  await expect(
    page.getByRole("heading", { name: "Meddelanden", level: 1 }),
  ).toBeVisible()
  await expect(tabs.getByRole("link", { name: /Snack/ })).toHaveAttribute(
    "aria-current",
    "page",
  )

  // The rest is in the "Du" sheet behind the avatar, and it closes on the
  // way out, so the new page isn't hidden behind it.
  await page.getByRole("button", { name: `Kontomeny för ${name}` }).click()
  const du = page.getByRole("dialog", { name })
  await expect(du).toBeVisible()
  await expect(du.getByRole("switch", { name: "Mörkt läge" })).toBeVisible()
  await du.getByRole("link", { name: "Topplista" }).click()
  await expect(page).toHaveURL("/leaderboard")
  await expect(du).toBeHidden()

  // A post, and a reaction from the picker. With reduced motion: Playwright's
  // WebKit scrolls a picker item into view smoothly, then focuses it on
  // mousedown (Safari doesn't). When the item ends up in the sticky header's
  // scroll padding, that focus scrolls the page again, the mouseup lands on
  // something else and the tap is lost. Reduced motion makes scrolls instant.
  await page.emulateMedia({ reducedMotion: "reduce" })
  await visit(page, "/")
  const words = `Från telefonen (${info.project.name}, ${Date.now()})`
  await page.getByLabel(`Vad händer, ${first}?`).fill(words)
  await page.getByRole("button", { name: "Posta" }).click()
  await expect(toast(page, "Tjoho, postat!")).toBeVisible()
  const post = page.locator('article[id^="s-"]').filter({ hasText: words })
  await expect(post).toBeVisible()
  const bar = post.locator("form.ui-reactions").first()
  await bar.getByRole("button", { name: "Reagera" }).click()
  await bar.getByRole("button", { name: "Tårta", exact: true }).click()
  await expect(bar.getByRole("button", { name: "Tårta, 1" })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
})

test("the shoutbox sheet fits a short screen and closes on a tap outside", async ({
  page,
}, info) => {
  const { first } = await phoneLogin(page, info, "mobsh", {
    iphone: "Ines Ifon",
    phone: "Petra Pixel",
  })
  await visit(page, "/")

  // The shoutbox opens as a sheet from the bottom, from the header's 📣.
  // On a short screen: an iPhone with the browser's bars showing is about
  // 375 × 600, where a full log once pushed the form out of the sheet.
  await page.setViewportSize({ width: 375, height: 600 })
  await page.getByRole("link", { name: /Megafonen/ }).click()
  const sheet = page.getByRole("dialog", { name: /Megafonen/ })
  await expect(sheet).toBeVisible()
  // Unique per run, so a retry against the same database matches only its own.
  const run = Date.now().toString(36)
  const shout = `Tjena från ${first}! (${run})`
  await sheet.getByRole("textbox", { name: "Skriv i Megafonen" }).fill(shout)
  await sheet.getByRole("button", { name: "Shouta!" }).click()
  await expect(sheet.getByText(shout)).toBeVisible()

  // A full log scrolls inside the sheet; the form stays whole and in view.
  // (Long shouts, 1.5 s apart: Megafonen has a cooldown.)
  for (let i = 1; i <= 3; i++) {
    await page.waitForTimeout(1600)
    const long = `Rad ${i} (${run}): ${"bla ".repeat(70)}`.trim()
    await sheet.getByRole("textbox", { name: "Skriv i Megafonen" }).fill(long)
    await sheet.getByRole("button", { name: "Shouta!" }).click()
    await expect(sheet.getByText(long)).toBeVisible()
  }
  const log = sheet.getByRole("log", { name: "Megafonen" })
  expect(
    await log.evaluate((el) => el.scrollHeight > el.clientHeight),
    "the log is full enough to scroll",
  ).toBe(true)
  // Only the log scrolls: the sheet's content around it fits as it is, so
  // the form needs no scrolling to reach, and nothing sticks out sideways.
  const overflow = await sheet
    .locator(":scope > .ui-content")
    .evaluate((el) => ({
      block: el.scrollHeight - el.clientHeight,
      inline: el.scrollWidth - el.clientWidth,
    }))
  expect(overflow).toEqual({ block: 0, inline: 0 })

  await sheet.getByRole("button", { name: "Stäng" }).click()
  await expect(sheet).toBeHidden()

  // A tap outside closes a sheet: by `closedby` in Chromium, and by
  // client/light-dismiss.ts in WebKit (the "iphone" project), which has none.
  await page.getByRole("link", { name: /Megafonen/ }).click()
  await expect(sheet).toBeVisible()
  await page.mouse.click(20, 20)
  await expect(sheet).toBeHidden()
})

test("no page scrolls sideways", async ({ page }, info) => {
  await phoneLogin(page, info, "mobw", {
    iphone: "Ivar Ifon",
    phone: "Pelle Pixel",
  })
  // Nothing is wider than the screen.
  for (const path of PAGES) {
    await page.goto(path)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(1)
  }
})

test("an open chat fits the screen: the messages scroll, not the page", async ({
  page,
}, info) => {
  const username = `cht_${info.project.name}`.slice(0, 20)
  const peer = `chp_${info.project.name}`.slice(0, 20)
  // Someone to write to (the link makes the account).
  adminLink(peer, "Pelle Prat")
  await page.goto(adminLink(username, "Chatta Chatt"))
  await page.getByRole("button", { name: "Logga in som Chatta Chatt" }).click()
  await expect(page).toHaveURL(/\/settings\/security/)

  // A run of bubbles from one person: OPUI hides every author name but the
  // first, and each bubble has hidden text of ours (the delete label).
  await visit(page, `/messages/${peer}`)
  const origin = new URL(page.url()).origin
  // Unique per run, so a retry against the same database matches only its own.
  const run = Date.now().toString(36)
  for (let i = 1; i <= 20; i++) {
    const response = await page.request.post(`/messages/${peer}?/send`, {
      form: { body: `Rad ${i} (${run})` },
      headers: { origin, "x-sveltekit-action": "true" },
    })
    expect(response.ok()).toBe(true)
  }
  await visit(page, `/messages/${peer}`)
  const thread = page.locator(".fh-chat-scroll")
  await expect(
    thread.getByText(`Rad 20 (${run})`, { exact: true }),
  ).toBeVisible()
  expect(
    await thread.evaluate((box) => box.scrollHeight - box.clientHeight),
    "the thread has something to scroll",
  ).toBeGreaterThan(100)
  const taller = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight,
  )
  expect(taller, "the page is taller than the screen").toBeLessThanOrEqual(1)
})

test("without a network, pages say so (and come back)", async ({
  page,
  browserName,
}, info) => {
  // Playwright can only take WebKit offline for requests, not its service worker.
  test.skip(browserName === "webkit", "service worker offline needs Chromium")
  const username = `off_${info.project.name}`.slice(0, 20)
  await page.goto(adminLink(username, "Olle Offline"))
  await page.getByRole("button", { name: "Logga in som Olle Offline" }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  await visit(page, "/")
  // The service worker installs on the first visit and takes over. A page
  // that began loading before it was active, and appeared after it claimed
  // its pages, stays without it: load that one again.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  if (!(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))))
    await visit(page, "/")
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true)

  await page.context().setOffline(true)
  await page.goto("/members")
  await expect(
    page.getByRole("heading", { name: "Du är offline" }),
  ).toBeVisible()
  await page.context().setOffline(false)
  await page.getByRole("link", { name: "Försök igen" }).click()
  await expect(
    page.getByRole("heading", { name: /Bejbs/, level: 1 }),
  ).toBeVisible()
})

test("the sticky header doesn't cover what the browser scrolls to", async ({
  page,
}, info) => {
  // Instant scrolling, so each check sees where a scroll ends up.
  await page.emulateMedia({ reducedMotion: "reduce" })
  const username = `hdr_${info.project.name}`.slice(0, 20)
  await page.goto(adminLink(username, "Hedda Header"))
  await page.getByRole("button", { name: "Logga in som Hedda Header" }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  await visit(page, "/")
  // Enough posts that the newest one can scroll up to the header.
  const posts = page.locator('article[id^="s-"]')
  // Unique per run, so a retry against the same database matches only its own.
  const run = `${info.project.name}, ${Date.now().toString(36)}`
  for (let i = 1; i <= 4; i++) {
    const words = `Rubrik ${i} (${run})`
    await page.getByLabel("Vad händer, Hedda?").fill(words)
    await page.getByRole("button", { name: "Posta" }).click()
    await expect(posts.filter({ hasText: words })).toBeVisible()
  }
  const id = await posts
    .filter({ hasText: `Rubrik 4 (${run})` })
    .getAttribute("id")

  // How far below the header's bottom edge an element's top is (negative: under it).
  const gapBelowHeader = (selector: string) =>
    page.evaluate((selector) => {
      const header = document
        .querySelector(".fh-shell-header")!
        .getBoundingClientRect()
      return Math.round(
        document.querySelector(selector)!.getBoundingClientRect().top -
          header.bottom,
      )
    }, selector)

  // A link to a post or comment, as from a notification.
  await page.goto(`/#${id}`)
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0)
  await expect.poll(() => gapBelowHeader(`#${id}`)).toBeGreaterThanOrEqual(0)

  // Its comment field, from just above the screen, brought into view the way
  // the browser does for a field that gets focus. (The on-screen keyboard that
  // does this on a real phone can't be emulated; it scrolls the same way.)
  const field = `#${id} .fh-comment-form textarea`
  // In the feed the field waits behind 💬.
  await page
    .locator(`#${id}`)
    .getByRole("button", { name: "Skriv en kommentar" })
    .click()
  await page.evaluate((field) => {
    const textarea = document.querySelector<HTMLTextAreaElement>(field)!
    const top = textarea.getBoundingClientRect().top + window.scrollY
    window.scrollTo({ top: top + 100, behavior: "instant" })
    textarea.focus({ preventScroll: true })
    textarea.scrollIntoView({ block: "nearest" })
  }, field)
  await expect.poll(() => gapBelowHeader(field)).toBeGreaterThanOrEqual(0)
})
