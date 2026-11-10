/**
 * On a phone. Runs in the "phone" project (Pixel 7, Chromium) and, in CI,
 * "iphone" (iPhone 15, WebKit, which isn't installed in every dev sandbox).
 * Uses the `page` fixture so the device emulation applies.
 */
import { expect, test } from "@playwright/test"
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

test("the menu, a post with a reaction, the shoutbox sheet, and no sideways scrolling", async ({
  page,
}, info) => {
  const username = `mob_${info.project.name}`.slice(0, 20)
  const name = info.project.name === "iphone" ? "Iris Ifon" : "Pia Pixel"
  const first = name.split(" ")[0]
  await page.goto(adminLink(username, name))
  await page.getByRole("button", { name: `Logga in som ${name}` }).click()
  await expect(page).toHaveURL(/\/settings\/security/)

  // The navigation is behind the menu button.
  await visit(page, "/")
  await expect(page.getByRole("navigation", { name: "Huvudmeny" })).toBeHidden()
  await page.getByRole("button", { name: "Öppna menyn" }).click()
  const drawer = page.getByRole("dialog", { name: "Huvudmeny" })
  await expect(drawer).toBeVisible()
  await drawer.getByRole("link", { name: /Meddelanden/ }).click()
  await expect(page).toHaveURL("/messages")
  // The drawer closes, so the new page isn't hidden behind it.
  await expect(drawer).toBeHidden()
  await expect(
    page.getByRole("heading", { name: "Meddelanden", level: 1 }),
  ).toBeVisible()

  // A post, and a reaction from the picker.
  await visit(page, "/")
  const words = `Från telefonen (${info.project.name}, ${Date.now()})`
  await page.getByLabel(`Vad händer, ${first}?`).fill(words)
  await page.getByRole("button", { name: "Publicera" }).click()
  await expect(toast(page, "Publicerat!")).toBeVisible()
  const post = page.locator('article[id^="s-"]').filter({ hasText: words })
  await expect(post).toBeVisible()
  const bar = post.locator("form.ui-reactions").first()
  await bar.getByRole("button", { name: "Reagera" }).click()
  await bar.getByRole("button", { name: "Tårta", exact: true }).click()
  await expect(bar.getByRole("button", { name: "Tårta, 1" })).toHaveAttribute(
    "aria-pressed",
    "true",
  )

  // The shoutbox opens as a sheet from the bottom.
  await page.getByRole("link", { name: /Shoutbox/ }).click()
  const sheet = page.getByRole("dialog", { name: /Shoutbox/ })
  await expect(sheet).toBeVisible()
  const shout = `Hej från ${first}!`
  await sheet.getByRole("textbox", { name: "Skriv i shoutboxen" }).fill(shout)
  await sheet.getByRole("button", { name: "Skicka" }).click()
  await expect(sheet.getByText(shout)).toBeVisible()
  await sheet.getByRole("button", { name: "Stäng" }).click()
  await expect(sheet).toBeHidden()

  // Nothing is wider than the screen.
  for (const path of PAGES) {
    await page.goto(path)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(1)
  }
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
  // The service worker installs on the first visit and takes over.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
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
    page.getByRole("heading", { name: /Medlemmar/, level: 1 }),
  ).toBeVisible()
})
