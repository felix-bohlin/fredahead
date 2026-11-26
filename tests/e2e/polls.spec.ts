import { type Browser, expect, type Page } from "@playwright/test"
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

// 📊 next to the text opens the editor.
async function openPollEditor(page: Page) {
  await page.getByRole("button", { name: "Omröstning", exact: true }).click()
  const editor = page.getByRole("dialog", { name: "Fixa en omröstning" })
  await expect(editor).toBeVisible()
  return editor
}

const pollPost = (page: Page) =>
  page
    .locator('article[id^="s-"]')
    .filter({ hasText: "Vilken tårta på festen?" })
    .first()

test("make a poll, vote once, see the results", async ({ browser }) => {
  const hugo = await loginAs(browser, "pl_hugo", "Hugo Fråga")
  const ida = await loginAs(browser, "pl_ida", "Ida Svar")

  // The text is the question; the options are made in a dialog.
  await visit(hugo.page, "/")
  await hugo.page
    .getByLabel("Vad händer, Hugo?")
    .fill("Vilken tårta på festen?")
  const editor = await openPollEditor(hugo.page)
  await editor.getByLabel("Alternativ 1").fill("Prinsesstårta")
  // Enter goes to the next option instead of publishing.
  await editor.getByLabel("Alternativ 1").press("Enter")
  await expect(editor.getByLabel("Alternativ 2")).toBeFocused()
  await editor.getByLabel("Alternativ 2").fill("Kladdkaka")
  await editor.getByLabel("Hur länge pågår den?").selectOption("1d")
  await editor.getByRole("button", { name: "Klar" }).click()
  await expect(editor).toBeHidden()
  // Closed, the poll stays attached and can be opened again.
  await expect(
    hugo.page.getByRole("button", { name: "Omröstning, 2 alternativ" }),
  ).toBeVisible()
  await hugo.page.getByRole("button", { name: "Posta" }).click()
  await expect(
    pollPost(hugo.page).getByRole("radio", { name: "Kladdkaka" }),
  ).toBeVisible()
  await expect(pollPost(hugo.page)).toContainText("0 röster · Slutar")

  // Ida votes and sees the results, with her choice marked.
  await visit(ida.page, "/")
  await pollPost(ida.page).getByRole("radio", { name: "Kladdkaka" }).check()
  await pollPost(ida.page).getByRole("button", { name: "Rösta" }).click()
  await expect(toast(ida.page, "Jippi! Din röst är räknad!")).toBeVisible()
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
  // Each option's row is a meter named by the option.
  await expect(
    pollPost(hugo.page)
      .getByRole("list", { name: /Resultat/ })
      .getByRole("meter", { name: "Prinsesstårta" }),
  ).toHaveAttribute("aria-valuetext", "50 %, 1 röst")

  // Who voted what: unfolds in the post, each option with its people.
  const details = pollPost(hugo.page).getByRole("button", {
    name: "Vem röstade vad?",
  })
  await details.click()
  await expect(details).toHaveAttribute("aria-expanded", "true")
  await expect(
    pollPost(hugo.page).getByRole("list", {
      name: "De som valde Kladdkaka",
    }),
  ).toContainText("Ida Svar")
  await expect(
    pollPost(hugo.page).getByRole("list", {
      name: "De som valde Prinsesstårta",
    }),
  ).toContainText("Hugo Fråga")
  await details.click()
  await expect(
    pollPost(hugo.page).getByRole("list", { name: /^De som valde/ }),
  ).toHaveCount(0)

  await hugo.context.close()
  await ida.context.close()
})

test("a poll needs at least two options", async ({ browser }) => {
  const hugo = await loginAs(browser, "pl_hugo2", "Hugo Igen")
  await visit(hugo.page, "/")
  await hugo.page.getByLabel("Vad händer, Hugo?").fill("Bara ett svar?")
  const editor = await openPollEditor(hugo.page)
  await editor.getByLabel("Alternativ 1").fill("Ja")
  await editor.getByRole("button", { name: "Klar" }).click()
  await hugo.page.getByRole("button", { name: "Posta" }).click()
  // The editor opens again with the problem, and what was typed is still there.
  await expect(
    editor.getByText("Hoppsan! En omröstning behöver 2–6 alternativ."),
  ).toBeVisible()
  await expect(editor.getByLabel("Alternativ 1")).toHaveValue("Ja")
  // Removing the poll clears it.
  await editor.getByRole("button", { name: "Släng omröstningen" }).click()
  await expect(editor).toBeHidden()
  await expect(
    hugo.page.getByRole("button", { name: /^Omröstning, / }),
  ).toHaveCount(0)
  await hugo.context.close()
})
