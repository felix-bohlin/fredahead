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

test("the guestbook: every greeting oldest first, ready to print", async ({
  browser,
}) => {
  const vera = await loginAs(browser, "book_vera", "Vera Vägg")
  const olle = await loginAs(browser, "book_olle", "Olle Ord")

  // Two greetings on Vera's wall.
  for (const words of ["Första hälsningen!", "Andra hälsningen!"]) {
    await visit(olle.page, "/u/book_vera")
    await olle.page.getByLabel(/Klottra på Vera Väggs vägg/).fill(words)
    await olle.page.getByRole("button", { name: "Klottra!" }).click()
    await expect(olle.page.getByText(words)).toBeVisible()
  }

  // From her own profile.
  await visit(vera.page, "/u/book_vera")
  await vera.page.getByRole("link", { name: /Gästboken/ }).click()
  await expect(vera.page).toHaveURL("/u/book_vera/book")
  await expect(
    vera.page.getByRole("heading", { name: "Vera Väggs gästbok", level: 1 }),
  ).toBeVisible()
  await expect(vera.page.getByText("2 hälsningar · 0 foton")).toBeVisible()
  const posts = vera.page.locator("article.fh-book-post")
  await expect(posts).toHaveCount(2)
  await expect(posts.first()).toContainText("Första hälsningen!")
  await expect(posts.first()).toContainText("Olle Ord")

  // Printed, it's only the book: no menu, no tools.
  await vera.page.emulateMedia({ media: "print" })
  await expect(
    vera.page.getByRole("button", { name: /Skriv ut eller spara som PDF/ }),
  ).toBeHidden()
  await expect(
    vera.page.getByRole("button", { name: /^Kontomeny för/ }),
  ).toBeHidden()
  await vera.page.emulateMedia({ media: "screen" })

  // It's hers (and admins'), not everyone's... but test logins are admins,
  // so check the rule with a non-admin path: a profile that doesn't exist.
  expect((await olle.page.goto("/u/nobody_here/book"))?.status()).toBe(404)

  await vera.context.close()
  await olle.context.close()
})
