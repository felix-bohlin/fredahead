import { type Browser, expect } from "@playwright/test"
import { test } from "./fixtures.ts"
import { adminLink, toast, visit } from "./helpers.ts"

test.describe.configure({ mode: "serial" })

async function loginAs(browser: Browser, username: string, name: string) {
  const context = await browser.newContext({ locale: "sv-SE" })
  const page = await context.newPage()
  await page.goto(adminLink(username, name))
  await page.getByRole("button", { name: `Logga in som ${name}` }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  return { context, page }
}

test("visits are logged, posting levels you up, and the leaderboard ranks everyone", async ({
  browser,
}) => {
  const petra = await loginAs(browser, "pt_petra", "Petra Poäng")
  const olof = await loginAs(browser, "pt_olof", "Olof Ostört")

  // Olof looks at Petra's profile; she sees him in her visitor log.
  await visit(olof.page, "/u/pt_petra")
  await expect(olof.page.getByText("Nivå 1: Nykomling")).toBeVisible()
  await expect
    .poll(async () => {
      await petra.page.goto("/u/pt_petra")
      return petra.page
        .getByRole("region", { name: "Vem har kikat in?" })
        .getByRole("link", { name: "Olof Ostört" })
        .count()
    })
    .toBe(1)
  // Your own visits don't count.
  await visit(olof.page, "/u/pt_olof")
  await expect(
    olof.page
      .getByRole("region", { name: "Vem har kikat in?" })
      .getByText("Ingen har kikat in än. Snart så!"),
  ).toBeVisible()

  // Three posts (10 points each) take Petra to level 2, announced in the feed.
  await visit(petra.page, "/")
  for (const text of ["Ett", "Två", "Tre"]) {
    await petra.page.getByLabel("Vad händer, Petra?").fill(`Poängjakt ${text}`)
    await petra.page.getByRole("button", { name: "Posta" }).click()
    await expect(
      petra.page
        .locator('article[id^="s-"]')
        .filter({ hasText: `Poängjakt ${text}` }),
    ).toBeVisible()
  }
  await petra.page.reload()
  // Others reaching level 2 the same day fold into the same row.
  await expect(
    petra.page
      .locator(".fh-event")
      .filter({ hasText: "Petra Poäng" })
      .filter({ hasText: "klättrade till nivå 2: Hälsar på! Grymt!" }),
  ).toBeVisible()
  // The first time she sees her own level-up: a toast (and confetti).
  await expect(
    toast(petra.page, "Du nådde nivå 2: Hälsar på! 🎉"),
  ).toBeVisible()
  await expect(petra.page.locator(".fh-confetti")).toBeAttached()
  // Only once on this device.
  await petra.page.reload()
  await expect(petra.page.locator(".fh-event").first()).toBeVisible()
  await expect(petra.page.locator(".fh-confetti")).toHaveCount(0)

  // The profile shows the level and the way to the next one.
  await visit(petra.page, "/u/pt_petra")
  await expect(
    petra.page.getByRole("link", { name: "Nivå 2: Hälsar på" }),
  ).toBeVisible()
  await expect(petra.page.getByText(/poäng kvar till Stammis/)).toBeVisible()

  // The leaderboard has her, with level and points.
  await petra.page.getByRole("link", { name: "Nivå 2: Hälsar på" }).click()
  await expect(petra.page).toHaveURL("/leaderboard")
  // On the podium or in the rows below it, marked as her.
  const row = petra.page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ hasText: "Petra Poäng" })
  await expect(row).toContainText("Nivå 2: Hälsar på")
  await expect(row).toContainText("31 poäng")
  await expect(row).toContainText("det är du!")

  await petra.context.close()
  await olof.context.close()
})
