import { type Browser, expect, type Page, test } from "@playwright/test"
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

const pollPost = (page: Page) =>
  page
    .locator('article[id^="s-"]')
    .filter({ hasText: "Vilken tårta på festen?" })
    .first()

test("make a poll, vote once, see the results", async ({ browser }) => {
  const hugo = await loginAs(browser, "pl_hugo", "Hugo Fråga")
  const ida = await loginAs(browser, "pl_ida", "Ida Svar")

  // The text is the question; the poll button opens the options.
  await visit(hugo.page, "/")
  await hugo.page
    .getByLabel("Vad händer, Hugo?")
    .fill("Vilken tårta på festen?")
  const toggle = hugo.page.getByRole("button", { name: "📊 Omröstning" })
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-expanded", "true")
  await hugo.page.getByLabel("Alternativ 1").fill("Prinsesstårta")
  await hugo.page.getByLabel("Alternativ 2").fill("Kladdkaka")
  await hugo.page.getByLabel("Pågår").selectOption("1d")
  await hugo.page.getByRole("button", { name: "Publicera" }).click()
  await expect(
    pollPost(hugo.page).getByRole("radio", { name: "Kladdkaka" }),
  ).toBeVisible()
  await expect(pollPost(hugo.page)).toContainText("0 röster · Slutar")

  // Ida votes and sees the results, with her choice marked.
  await visit(ida.page, "/")
  await pollPost(ida.page).getByRole("radio", { name: "Kladdkaka" }).check()
  await pollPost(ida.page).getByRole("button", { name: "Rösta" }).click()
  await expect(toast(ida.page, "Din röst är räknad!")).toBeVisible()
  const results = pollPost(ida.page).getByRole("list", { name: /Resultat/ })
  await expect(
    results.getByRole("listitem").filter({ hasText: "Kladdkaka" }),
  ).toContainText("din röst")
  await expect(
    results.getByRole("listitem").filter({ hasText: "Kladdkaka" }),
  ).toContainText("100 %")
  await expect(pollPost(ida.page)).toContainText("1 röst")

  // Hugo hasn't voted, so he still gets the choices; then 50/50.
  await hugo.page.reload()
  await pollPost(hugo.page)
    .getByRole("radio", { name: "Prinsesstårta" })
    .check()
  await pollPost(hugo.page).getByRole("button", { name: "Rösta" }).click()
  await expect(pollPost(hugo.page)).toContainText("2 röster")
  await expect(
    pollPost(hugo.page)
      .getByRole("list", { name: /Resultat/ })
      .getByRole("progressbar", { name: /Prinsesstårta: 50 %/ }),
  ).toBeVisible()

  await hugo.context.close()
  await ida.context.close()
})

test("a poll needs at least two options", async ({ browser }) => {
  const hugo = await loginAs(browser, "pl_hugo2", "Hugo Igen")
  await visit(hugo.page, "/")
  await hugo.page.getByLabel("Vad händer, Hugo?").fill("Bara ett svar?")
  await hugo.page.getByRole("button", { name: "📊 Omröstning" }).click()
  await hugo.page.getByLabel("Alternativ 1").fill("Ja")
  await hugo.page.getByRole("button", { name: "Publicera" }).click()
  await expect(
    hugo.page.getByText("En omröstning behöver 2–6 alternativ."),
  ).toBeVisible()
  // What was typed is still there.
  await expect(hugo.page.getByLabel("Alternativ 1")).toHaveValue("Ja")
  await hugo.context.close()
})
