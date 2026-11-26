import { readFile } from "node:fs/promises"
import { type Browser, expect } from "@playwright/test"
import { test } from "./fixtures.ts"
import { adminLink, visit } from "./helpers.ts"

async function loginAs(browser: Browser, username: string, name: string) {
  const context = await browser.newContext({ locale: "sv-SE" })
  const page = await context.newPage()
  await page.goto(adminLink(username, name))
  await page.getByRole("button", { name: `Logga in som ${name}` }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  return { context, page }
}

test("your data as a zip, then deleting the account", async ({ browser }) => {
  // Test logins are admins, and the last admin can't leave: two of them.
  const other = await loginAs(browser, "acc_vera", "Vera Kvar")
  const { context, page } = await loginAs(browser, "acc_ulla", "Ulla Utflytt")
  await visit(page, "/")
  await page.getByLabel("Vad händer, Ulla?").fill("Mitt sista inlägg, kanske.")
  await page.getByRole("button", { name: "Posta" }).click()
  await expect(
    page.locator('article[id^="s-"]').filter({ hasText: "Mitt sista inlägg" }),
  ).toBeVisible()

  // The account menu leads here.
  await visit(page, "/settings/account")
  await expect(page.getByRole("heading", { name: "Ditt konto" })).toBeVisible()

  // Everything, zipped in the browser.
  const download = page.waitForEvent("download")
  await page.getByRole("link", { name: "Ladda ner allt" }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(
    /^fredahead-acc_ulla-\d{4}-\d{2}-\d{2}\.zip$/,
  )
  const bytes = await readFile(await file.path())
  expect(bytes.readUInt32LE(0)).toBe(0x04034b50)
  expect(bytes.toString("utf8")).toContain("Mitt sista inlägg, kanske.")
  await expect(
    page.getByRole("status").filter({ hasText: "Klart som korvspad!" }),
  ).toBeVisible()

  // The username is the confirmation.
  await page.getByLabel(/Skriv ditt användarnamn/).fill("fel")
  await page.getByRole("button", { name: "Radera mitt konto" }).click()
  await expect(
    page.getByText(
      "Hoppsan, det där är inte ditt användarnamn. Kolla stavningen!",
    ),
  ).toBeVisible()
  await page.getByLabel(/Skriv ditt användarnamn/).fill("acc_ulla")
  await page.getByRole("button", { name: "Radera mitt konto" }).click()
  await expect(page).toHaveURL("/login?bye=1")
  await expect(page.getByText("Ditt konto är raderat.")).toBeVisible()

  // Logged out for good; the profile is gone; the post stays, unsigned.
  await page.goto("/")
  await expect(page.getByRole("link", { name: "Logga in" })).toBeVisible()
  const profile = await other.page.goto("/u/acc_ulla")
  expect(profile?.status()).toBe(404)
  await visit(other.page, "/")
  const post = other.page
    .locator('article[id^="s-"]')
    .filter({ hasText: "Mitt sista inlägg" })
  await expect(post).toContainText("Före detta Fredaheadare")
  await expect(post).not.toContainText("Ulla")
  await other.context.close()
  await context.close()
})
