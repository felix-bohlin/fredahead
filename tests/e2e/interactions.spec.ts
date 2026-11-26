import {
  type Browser,
  devices,
  expect,
  type Locator,
  type Page,
} from "@playwright/test"
import { test } from "./fixtures.ts"
import { adminLink, toast, visit } from "./helpers.ts"

test.describe.configure({ mode: "serial" })

async function loginAs(
  browser: Browser,
  username: string,
  name: string,
  options: { javaScriptEnabled?: boolean } = {},
) {
  const context = await browser.newContext({ locale: "sv-SE", ...options })
  const page = await context.newPage()
  await page.goto(adminLink(username, name))
  await page.getByRole("button", { name: `Logga in som ${name}` }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  return { context, page }
}

/**
 * Playwright's "stable" check polls animation frames, which stall on pages
 * running without JavaScript, so clicks there skip it (the JS test covers
 * the same elements with full checks).
 */
const tap = (locator: Locator) => locator.click({ force: true })

const postWith = (page: Page, text: string) =>
  page.locator('article[id^="s-"]').filter({ hasText: text }).first()

test("react and comment with JavaScript; who reacted; owners tidy up", async ({
  browser,
}) => {
  const anna = await loginAs(browser, "rx_anna", "Anna Reakt")
  await anna.page.goto("/")
  await anna.page.getByLabel("Vad händer, Anna?").fill("Kalas på lördag!")
  await anna.page.getByRole("button", { name: "Posta" }).click()
  await expect(postWith(anna.page, "Kalas på lördag!")).toBeVisible()

  const erik = await loginAs(browser, "rx_erik", "Erik Reakt")
  await erik.page.goto("/")
  const post = postWith(erik.page, "Kalas på lördag!")
  const bar = post.locator("form.ui-reactions").first()

  // Pick 🎂 from the menu: a pressed pill with a count appears.
  await bar.getByRole("button", { name: "Reagera" }).click()
  await bar.getByRole("button", { name: "Tårta", exact: true }).click()
  const cake = bar.getByRole("button", { name: "Tårta, 1" })
  await expect(cake).toHaveAttribute("aria-pressed", "true")
  await expect(bar.getByRole("status")).toHaveText("Du reagerade med tårta.")

  // Pressing the pill again (keyboard) takes it back; focus stays in the bar.
  await cake.focus()
  await erik.page.keyboard.press("Enter")
  await expect(bar.getByRole("button", { name: /^Tårta/ })).toHaveCount(0)
  await expect(bar.getByRole("button", { name: "Reagera" })).toBeFocused()
  await expect(bar.getByRole("group", { name: "Reaktioner" })).toBeVisible()
  // 👍 is always the first pill, so liking takes one tap.
  await bar.getByRole("button", { name: "Gilla", exact: true }).click()
  await expect(bar.getByRole("button", { name: "Gilla, 1" })).toHaveAttribute(
    "aria-pressed",
    "true",
  )

  // Toggling a pill with the keyboard keeps focus on it.
  await visit(anna.page, "/")
  const annaBar = postWith(anna.page, "Kalas på lördag!")
    .locator("form.ui-reactions")
    .first()
  await annaBar.getByRole("button", { name: "Gilla, 1" }).focus()
  await anna.page.keyboard.press("Enter")
  const liked = annaBar.getByRole("button", { name: "Gilla, 2" })
  await expect(liked).toHaveAttribute("aria-pressed", "true")
  await expect(liked).toBeFocused()
  // The pill changes at once, but a press while it's saved is ignored: the
  // next one waits for the announcement that it's saved.
  await expect(annaBar.getByRole("status")).toHaveText(
    "Du reagerade med gilla.",
  )
  // And back: Erik's like keeps the pill, and focus stays on it.
  await anna.page.keyboard.press("Enter")
  const unliked = annaBar.getByRole("button", { name: "Gilla, 1" })
  await expect(unliked).toHaveAttribute("aria-pressed", "false")
  await expect(unliked).toBeFocused()
  await expect(annaBar.getByRole("status")).toHaveText(
    "Reaktionen gilla är borttagen.",
  )

  // A comment (the field waits behind 💬 in the feed), and a reaction on it.
  await post.getByRole("button", { name: "Skriv en kommentar" }).click()
  await expect(
    post.getByRole("textbox", { name: "Skriv en kommentar" }),
  ).toBeFocused()
  await post
    .getByRole("textbox", { name: "Skriv en kommentar" })
    .fill("Jag kommer! 🎉")
  await post.getByRole("button", { name: "Kommentera" }).click()
  const comment = post
    .locator("li.fh-comment")
    .filter({ hasText: "Jag kommer!" })
  await expect(comment).toBeVisible()
  await expect(
    post.getByRole("textbox", { name: "Skriv en kommentar" }),
  ).toHaveValue("")
  const commentBar = comment.locator("form.ui-reactions")
  await commentBar.getByRole("button", { name: "Reagera" }).click()
  await commentBar.getByRole("button", { name: "Skratt", exact: true }).click()
  await expect(
    commentBar.getByRole("button", { name: "Skratt, 1" }),
  ).toBeVisible()

  // Who reacted? There's no link with JavaScript: hovering a pill shows
  // the names behind it, and leaving it hides them again.
  await expect(
    post.getByRole("link", { name: "Vilka reagerade? 👀" }),
  ).toHaveCount(0)
  const like = post.getByRole("button", { name: "Gilla, 1" }).first()
  await like.hover()
  const tip = post.getByRole("tooltip").first()
  await expect(tip).toBeVisible()
  await expect(tip).toContainText("Gilla")
  await expect(tip).toContainText("Erik Reakt")
  await expect(like).toHaveAccessibleDescription(/Erik Reakt/)
  await erik.page.mouse.move(0, 0)
  await expect(tip).toBeHidden()

  // A right click on a pill opens the drawer with everyone, for a comment's
  // reactions as well.
  const drawer = erik.page.getByRole("dialog", { name: "Reaktioner" })
  await commentBar
    .getByRole("button", { name: "Skratt, 1" })
    .click({ button: "right" })
  await expect(drawer.getByRole("region", { name: "Skratt" })).toContainText(
    "Erik Reakt",
  )
  await erik.page.keyboard.press("Escape")
  await expect(drawer).toBeHidden()
  await erik.context.close()

  // Anna owns the post, so she can remove Erik's comment.
  await anna.page.reload()
  const annasPost = postWith(anna.page, "Kalas på lördag!")
  await expect(
    annasPost.getByRole("button", { name: "Gilla, 1" }),
  ).toHaveAttribute("aria-pressed", "false")
  const erikComment = annasPost
    .locator("li.fh-comment")
    .filter({ hasText: "Jag kommer!" })
  anna.page.once("dialog", (dialog) => dialog.accept())
  await erikComment.getByRole("button", { name: "Ta bort" }).click()
  await expect(toast(anna.page, "Puff! Kommentaren är borta.")).toBeVisible()
  await expect(annasPost.locator("li.fh-comment")).toHaveCount(0)
  await anna.context.close()
})

test("holding a reaction shows who reacted, without pressing it", async ({
  browser,
}) => {
  const context = await browser.newContext({
    ...devices["Pixel 7"],
    locale: "sv-SE",
  })
  const page = await context.newPage()
  await page.goto(adminLink("rx_hold", "Hilda Håll"))
  await page.getByRole("button", { name: "Logga in som Hilda Håll" }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  await visit(page, "/")

  const post = postWith(page, "Kalas på lördag!")
  const bar = post.locator("form.ui-reactions").first()
  await bar.getByRole("button", { name: "Reagera" }).tap()
  await bar.getByRole("button", { name: "Hjärta", exact: true }).tap()
  const heart = bar.getByRole("button", { name: "Hjärta, 1" })
  await expect(heart).toHaveAttribute("aria-pressed", "true")
  await expect(bar).not.toHaveAttribute("aria-busy")

  // On a touch screen there is no link and nothing to hover: holding a pill is the way.
  await expect(
    post.getByRole("link", { name: "Vilka reagerade? 👀" }),
  ).toHaveCount(0)

  // A real finger: down, held past the long-press time, then lifted. The
  // pill sits mid-screen first (with room to scroll, however short the
  // feed), so the spot is above the bottom drawer and the tap there below
  // lands outside it.
  await page.evaluate(() => {
    document.body.style.paddingBlockEnd = "100vh"
  })
  await heart.evaluate((pill) =>
    pill.scrollIntoView({ block: "center", behavior: "instant" }),
  )
  const box = (await heart.boundingBox())!
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const cdp = await context.newCDPSession(page)
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [point],
  })
  // It opens while the finger is still down, with the held reaction first.
  const drawer = page.getByRole("dialog", { name: "Reaktioner" })
  await expect(drawer.getByRole("region").first()).toHaveAccessibleName(
    "Hjärta",
  )
  await expect(drawer.getByRole("region", { name: "Hjärta" })).toContainText(
    "Hilda Håll",
  )
  await expect(drawer.getByRole("region", { name: "Gilla" })).toContainText(
    "Erik Reakt",
  )
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  })

  // Letting go neither closes the drawer nor takes the reaction back.
  await page.waitForTimeout(600)
  await expect(drawer).toBeVisible()
  await expect(heart).toHaveAttribute("aria-pressed", "true")

  // A tap outside closes it, and doesn't press what was under the finger.
  await page.touchscreen.tap(point.x, point.y)
  await expect(drawer).toBeHidden()
  await page.waitForTimeout(600)
  await expect(heart).toHaveAttribute("aria-pressed", "true")

  // A short tap is still a press.
  await heart.tap()
  await expect(bar.getByRole("button", { name: /^Hjärta/ })).toHaveCount(0)
  await context.close()
})

test("reactions and comments work without JavaScript", async ({ browser }) => {
  const writer = await loginAs(browser, "rx_writer", "Wilma Skriv")
  await writer.page.goto("/")
  await writer.page.getByLabel("Vad händer, Wilma?").fill("Utan JavaScript då?")
  await writer.page.getByRole("button", { name: "Posta" }).click()
  await expect(postWith(writer.page, "Utan JavaScript då?")).toBeVisible()
  await writer.context.close()

  const olle = await loginAs(browser, "rx_nojs", "Olle Utan", {
    javaScriptEnabled: false,
  })
  await olle.page.goto("/")
  const post = postWith(olle.page, "Utan JavaScript då?")
  const bar = post.locator("form.ui-reactions").first()
  // The picker opens with the browser's own popover commands.
  await bar.getByRole("button", { name: "Reagera" }).click()
  // Playwright's stability check stalls on the opening menu when the page has
  // no JavaScript (it is stable; see the JS test), so skip that check here.
  await bar
    .getByRole("button", { name: "Hjärta", exact: true })
    .click({ force: true })
  await expect(olle.page).toHaveURL(/\/#s-\d+$/)
  await expect(
    postWith(olle.page, "Utan JavaScript då?").getByRole("button", {
      name: "Hjärta, 1",
    }),
  ).toHaveAttribute("aria-pressed", "true")

  const again = postWith(olle.page, "Utan JavaScript då?")
  await again
    .getByRole("textbox", { name: "Skriv en kommentar" })
    .fill("Funkar fint!")
  // A forced tap clicks where the button is right now: wait until the
  // scroll to the post (#s-…) has settled.
  const send = again.getByRole("button", { name: "Kommentera" })
  await expect(send).toBeInViewport()
  await tap(send)
  await expect(
    postWith(olle.page, "Utan JavaScript då?")
      .locator("li.fh-comment")
      .filter({ hasText: "Funkar fint!" }),
  ).toBeVisible()

  // Who reacted is a plain page here: nothing can be held without JavaScript.
  await tap(
    postWith(olle.page, "Utan JavaScript då?")
      .getByRole("link", { name: "Vilka reagerade? 👀" })
      .first(),
  )
  await expect(
    olle.page.getByRole("heading", { name: "Reaktioner" }),
  ).toBeVisible()
  await expect(olle.page.getByRole("region", { name: "Hjärta" })).toContainText(
    "Olle Utan",
  )
  await olle.context.close()
})

test("a reaction and a comment show before the server has answered", async ({
  browser,
}) => {
  const { context, page } = await loginAs(browser, "rx_quick", "Snabb Sara")
  await page.goto("/")
  await page.getByLabel("Vad händer, Snabb?").fill("Snabbt nu!")
  await page.getByRole("button", { name: "Posta" }).click()
  const post = postWith(page, "Snabbt nu!")
  await expect(post).toBeVisible()

  // Saves take two seconds from here on; the page doesn't wait for them.
  const slow = { react: 0, comment: 0 }
  await page.route(/\/s\/\d+\?\/(react|comment)$/, async (route) => {
    slow[route.request().url().endsWith("react") ? "react" : "comment"]++
    await new Promise((resolve) => setTimeout(resolve, 2000))
    await route.continue()
  })

  const bar = post.locator("form.ui-reactions").first()
  await bar.getByRole("button", { name: "Reagera" }).click()
  await bar.getByRole("button", { name: "Hjärta", exact: true }).click()
  await expect(bar.getByRole("button", { name: "Hjärta, 1" })).toHaveAttribute(
    "aria-pressed",
    "true",
    { timeout: 500 },
  )
  // Then saved and announced; still there after the refresh.
  await expect(bar.getByRole("status")).toHaveText("Du reagerade med hjärta.")
  await expect(bar.getByRole("button", { name: "Hjärta, 1" })).toBeVisible()

  await post.getByRole("button", { name: "Skriv en kommentar" }).click()
  const field = post.getByRole("textbox", { name: "Skriv en kommentar" })
  await field.fill("Direkt!")
  await post.getByRole("button", { name: "Kommentera" }).click()
  const pending = post.locator("li.fh-comment-pending", { hasText: "Direkt!" })
  await expect(pending).toBeVisible({ timeout: 500 })
  await expect(field).toHaveValue("")
  // Once saved, the real comment (with its reaction bar) takes its place.
  const saved = post.locator("li.fh-comment:not(.fh-comment-pending)", {
    hasText: "Direkt!",
  })
  await expect(saved.locator("form.ui-reactions")).toBeVisible()
  await expect(pending).toHaveCount(0)
  expect(slow).toEqual({ react: 1, comment: 1 })

  // A save that fails takes the reaction back, and says so.
  await page.unroute(/\/s\/\d+\?\/(react|comment)$/)
  await page.route(/\/s\/\d+\?\/react$/, (route) =>
    route.fulfill({ status: 500, body: "nope" }),
  )
  await bar.getByRole("button", { name: "Gilla", exact: true }).click()
  await expect(
    toast(page, "Hoppsan! Reaktionen gick inte fram. Försök igen."),
  ).toBeVisible()
  await expect(bar.getByRole("button", { name: "Gilla, 1" })).toHaveCount(0)
  await expect(
    bar.getByRole("button", { name: "Gilla", exact: true }),
  ).toHaveAttribute("aria-pressed", "false")
  await expect(bar.getByRole("button", { name: "Hjärta, 1" })).toBeVisible()
  await context.close()
})
