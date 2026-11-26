import { type Browser, expect, type Page } from "@playwright/test"
import { test } from "./fixtures.ts"
import { adminLink } from "./helpers.ts"

test.describe.configure({ mode: "serial" })

async function loginAs(browser: Browser, username: string, name: string) {
  const context = await browser.newContext({ locale: "sv-SE" })
  const page = await context.newPage()
  await page.goto(adminLink(username, name))
  await page.getByRole("button", { name: `Logga in som ${name}` }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  return { context, page }
}

/**
 * The pulse pauses in hidden tabs and polls as soon as a tab is shown again,
 * so bringing the page to the front (after another browser window was in
 * front) makes it poll right away instead of in 30 s.
 */
async function pollNow(page: Page) {
  await page.bringToFront()
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  )
}

test("wall posts, reactions and comments notify; reading clears the badge", async ({
  browser,
}) => {
  const nora = await loginAs(browser, "nt_nora", "Nora Notis")
  await nora.page.goto("/")
  await nora.page.getByLabel("Vad händer, Nora?").fill("Fika imorgon?")
  await nora.page.getByRole("button", { name: "Posta" }).click()
  await expect(
    nora.page.locator('article[id^="s-"]').filter({ hasText: "Fika imorgon?" }),
  ).toBeVisible()
  const bell = nora.page.getByRole("button", { name: "Notiser" })

  const sam = await loginAs(browser, "nt_sam", "Sam Svar")
  await sam.page.goto("/u/nt_nora")
  await sam.page
    .getByRole("textbox", { name: /Klottra på/ })
    .fill("Tjena Nora!")
  await sam.page.getByRole("button", { name: "Klottra!" }).click()
  await expect(
    sam.page.locator('article[id^="s-"]').filter({ hasText: "Tjena Nora!" }),
  ).toBeVisible()
  await sam.page.goto("/")
  const post = sam.page
    .locator('article[id^="s-"]')
    .filter({ hasText: "Fika imorgon?" })
  const bar = post.locator("form.ui-reactions").first()
  await bar.getByRole("button", { name: "Reagera" }).click()
  await bar.getByRole("button", { name: "Tårta", exact: true }).click()
  await expect(bar.getByRole("button", { name: "Tårta, 1" })).toBeVisible()
  await post.getByRole("button", { name: "Skriv en kommentar" }).click()
  await post.getByRole("textbox", { name: "Skriv en kommentar" }).fill("Gärna!")
  await post.getByRole("button", { name: "Kommentera" }).click()
  await expect(
    post.locator("li.fh-comment").filter({ hasText: "Gärna!" }),
  ).toBeVisible()
  await sam.context.close()

  // Nora's page notices without a reload: the badge and "new in the feed".
  await pollNow(nora.page)
  // The count is part of the bell button's name (and shown on the badge).
  await expect(
    nora.page.getByRole("button", { name: "Notiser, 3 olästa" }),
  ).toBeVisible()
  await expect(nora.page.locator(".fh-bell .ui-indicator")).toContainText("3")
  await expect(
    nora.page.getByRole("button", { name: /Nytt i flödet/ }),
  ).toBeVisible()
  await nora.page.getByRole("button", { name: /Nytt i flödet/ }).click()
  await expect(
    nora.page.getByText("Sam Svar klottrade på Nora Notis vägg"),
  ).toBeVisible()

  // The bell opens a popover with the newest ones; opening it reads them.
  await bell.click()
  const popover = nora.page.locator("#fh-notif-menu")
  await expect(popover).toBeVisible()
  await expect(popover.locator("a[data-unread]")).toHaveCount(3)
  await expect(popover).toContainText("Sam Svar kommenterade ditt inlägg")
  await expect(popover).toContainText(
    "Sam Svar reagerade med 🎂 på ditt inlägg",
  )
  await expect(popover).toContainText("Sam Svar klottrade på din vägg")
  await expect(nora.page.locator(".fh-bell .ui-indicator")).toBeHidden()

  // The full list is a link away, and the popover closes on the way.
  await popover.getByRole("link", { name: "Kika på alla notiser" }).click()
  await expect(nora.page).toHaveURL("/notifications")
  await expect(popover).toBeHidden()
  const list = nora.page.locator(".fh-notifications")
  await expect(list.locator("li")).toHaveCount(3)
  await expect(list.locator("li[data-unread]")).toHaveCount(0)

  // Each one links to what it's about.
  await list.getByRole("link", { name: /reagerade/ }).click()
  await expect(nora.page).toHaveURL(/\/s\/\d+$/)
  await expect(nora.page.getByText("Fika imorgon?")).toBeVisible()
  await nora.context.close()
})
