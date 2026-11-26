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

test("ask, accept, see it in the feed, set a status, unfriend", async ({
  browser,
}) => {
  const asa = await loginAs(browser, "fr_asa", "Åsa Fråga")
  const bo = await loginAs(browser, "fr_bo", "Bo Svar")

  await visit(asa.page, "/u/fr_bo")
  await asa.page.getByRole("button", { name: "Adda som vän" }).click()
  await expect(toast(asa.page, "Vänförfrågan är på väg! 💌")).toBeVisible()
  await expect(
    asa.page.getByText("Vänförfrågan skickad – håller tummarna, bejb!", {
      exact: true,
    }),
  ).toBeVisible()

  // Bo gets a notification (under Idag) and says yes right there.
  await visit(bo.page, "/notifications")
  const today = bo.page.getByRole("region", { name: "Idag" })
  await expect(
    today.getByRole("link", { name: /Åsa Fråga vill adda dig som vän/ }),
  ).toBeVisible()
  const answer = today.getByRole("group", { name: "Svara Åsa Fråga" })
  await answer.getByRole("button", { name: "Ja, gärna!" }).click()
  await expect(toast(bo.page, "Fixat!")).toBeVisible()
  // Answered, so the request is gone from the list.
  await expect(answer).toBeHidden()

  await visit(bo.page, "/u/fr_asa")
  await expect(bo.page.getByText("Ni är polare 🤝")).toBeVisible()
  const friends = bo.page.getByRole("region", { name: /Vänner/ })
  // Åsa's friends now include Bo.
  await expect(friends.getByRole("link", { name: "Bo Svar" })).toHaveCount(1)
  await expect(bo.page.getByRole("heading", { name: /^Vänner/ })).toContainText(
    "1 vän",
  )

  // Bejbs: search as you type.
  await visit(bo.page, "/members")
  await bo.page
    .getByRole("searchbox", { name: "Leta efter en polare" })
    .fill("fråga")
  const main = bo.page.getByRole("main")
  await expect(main.getByRole("link", { name: /Åsa Fråga/ })).toBeVisible()
  await expect(main.getByRole("link", { name: /Bo Svar/ })).toHaveCount(0)

  await bo.page.goto("/?tab=events")
  await expect(
    bo.page.locator(".fh-event").filter({ hasText: "är nu vänner" }).first(),
  ).toContainText("Bo Svar å Åsa Fråga är nu vänner! 🤝")

  // A status line on Åsa's profile and in the feed, set in a sheet from
  // the status line itself.
  await visit(asa.page, "/u/fr_asa")
  await asa.page.getByRole("button", { name: /Ändra humör å status/ }).click()
  const sheet = asa.page.getByRole("dialog", { name: "Ändra humör å status" })
  await sheet.getByLabel("Din status").fill("Bakar tårta 🎂")
  // The moods are a ToggleGroup: a visually hidden radio in each label.
  await sheet.locator("label").filter({ hasText: "busig" }).click()
  await expect(sheet.getByRole("radio", { name: /busig/ })).toBeChecked()
  await sheet.getByRole("button", { name: "Uppdatera" }).click()
  await expect(sheet).toBeHidden()
  await expect(toast(asa.page, "Snyggt! Statusen är uppdaterad.")).toBeVisible()
  await expect(asa.page.locator(".fh-status")).toContainText("”Bakar tårta 🎂”")
  await expect(asa.page.locator(".fh-status")).toContainText("busig")
  await asa.page.goto("/?tab=events")
  const statusEvent = asa.page
    .locator(".fh-event")
    .filter({ hasText: "ny status" })
    .first()
  await expect(statusEvent).toContainText(
    "Åsa Fråga har ny status: ”Bakar tårta 🎂”",
  )
  await expect(statusEvent).toContainText("busig")

  // Unfriending is in the friendship sheet, and asks first.
  await visit(asa.page, "/u/fr_bo")
  await asa.page.getByRole("button", { name: "Vänskapsgrejer" }).click()
  asa.page.once("dialog", (dialog) => dialog.accept())
  await asa.page.getByRole("button", { name: "Ta bort som vän" }).click()
  await expect(
    asa.page.getByRole("button", { name: "Adda som vän" }),
  ).toBeVisible()
  await asa.context.close()
  await bo.context.close()
})
