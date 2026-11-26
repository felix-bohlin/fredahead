import { type Browser, expect, type Page } from "@playwright/test"
import { test } from "./fixtures.ts"
import { adminLink, toast, visit } from "./helpers.ts"

async function loginAs(browser: Browser, username: string, name: string) {
  const context = await browser.newContext({ locale: "sv-SE" })
  const page = await context.newPage()
  await page.goto(adminLink(username, name))
  await page.getByRole("button", { name: `Logga in som ${name}` }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  return { context, page }
}

/** Rests the mouse on someone's name on the page; resolves to the card. */
async function hoverName(page: Page, name: string) {
  const link = page
    .getByRole("main")
    .getByRole("link", { name: new RegExp(name) })
    .first()
  // Scrolled into view first, and a frame later the mouse arrives: a scroll
  // after the mouse lands cancels the card (on purpose), and hover()'s own
  // scrolling would do just that when the name starts below the fold.
  await link.scrollIntoViewIfNeeded()
  await page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  )
  await link.hover()
  const card = page.locator(".fh-hovercard")
  await expect(card).toBeVisible()
  return card
}

test("resting the mouse on a name pops up a profile card", async ({ page }) => {
  await visit(page, adminLink("hc_admin", "Hedda Hover"))
  await page.getByRole("button", { name: "Logga in som Hedda Hover" }).click()
  await expect(page).toHaveURL(/\/settings\/security/)

  await visit(page, "/members")
  await expect(page.locator(".fh-hovercard")).toBeHidden()

  // In the member list (the ticker above it scrolls names past too).
  const card = await hoverName(page, "Hedda Hover")
  await expect(card).toContainText("@hc_admin")
  await expect(card).toContainText("Det är ju du!")
  await expect(card).toContainText("Nivå 1")
  await expect(card.locator('a[href="/u/hc_admin"]').first()).toBeVisible()
  // Your own card: no friend button, no message.
  await expect(card.locator("button")).toHaveCount(0)
  await expect(card.locator('a[href^="/messages/"]')).toHaveCount(0)

  // Away from the link (and not onto the card), it closes after a moment.
  await page.mouse.move(0, 0)
  await expect(card).toBeHidden()

  // Someone who isn't here: no card data.
  const response = await page.request.get("/api/members/nobody_here")
  expect(response.status()).toBe(404)
})

test("adding a friend, taking it back and saying yes, all from the card", async ({
  browser,
}) => {
  const ada = await loginAs(browser, "hc_ada", "Ada Hovra")
  const bert = await loginAs(browser, "hc_bert", "Bert Hovrad")

  // The card is aria-hidden (it's all on the profile too), so these look
  // for its buttons by text rather than by role.
  const button = (card: ReturnType<Page["locator"]>, label: string) =>
    card.locator("button", { hasText: label })

  await visit(ada.page, "/members")
  const card = await hoverName(ada.page, "Bert Hovrad")
  await expect(card.locator('a[href="/messages/hc_bert"]')).toBeVisible()
  await button(card, "Adda som vän").click()
  await expect(toast(ada.page, "Vänförfrågan är på väg! 💌")).toBeVisible()
  // The card stays open and shows where you stand now, with a way back.
  await expect(card).toContainText(
    "Vänförfrågan skickad – håller tummarna, bejb!",
  )
  await expect(button(card, "Adda som vän")).toHaveCount(0)

  await button(card, "Ångra").click()
  await expect(toast(ada.page, "Fixat!")).toBeVisible()
  await expect(button(card, "Adda som vän")).toBeVisible()
  await expect(card).not.toContainText("Vänförfrågan skickad")

  await button(card, "Adda som vän").click()
  await expect(card).toContainText(
    "Vänförfrågan skickad – håller tummarna, bejb!",
  )

  // After a reload the card still knows: no stale "Adda som vän".
  await visit(ada.page, "/members")
  const again = await hoverName(ada.page, "Bert Hovrad")
  await expect(again).toContainText(
    "Vänförfrågan skickad – håller tummarna, bejb!",
  )

  // Only ask, say yes and take back: no saying no or unfriending here.
  const other = await ada.page.request.post("/api/members/hc_bert/friend", {
    data: { do: "unfriend" },
    headers: { origin: new URL(ada.page.url()).origin },
  })
  expect(other.status()).toBe(400)

  // Bert sees Ada's ask on her card and says yes there.
  await visit(bert.page, "/members")
  const bertsCard = await hoverName(bert.page, "Ada Hovra")
  await expect(bertsCard).toContainText("Ada Hovra vill bli din vän!")
  await button(bertsCard, "Ja, gärna!").click()
  await expect(toast(bert.page, "Fixat!")).toBeVisible()
  await expect(bertsCard).toContainText("Ni är polare 🤝")
  await expect(bertsCard).toContainText("1 polare")
  await expect(button(bertsCard, "Ja, gärna!")).toHaveCount(0)

  await ada.context.close()
  await bert.context.close()
})
