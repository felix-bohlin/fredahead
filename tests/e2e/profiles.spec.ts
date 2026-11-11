import { type Browser, expect, type Page, test } from "@playwright/test"
import { adminLink, toast, virtualAuthenticator, visit } from "./helpers.ts"

test.describe.configure({ mode: "serial" })

async function loginAs(browser: Browser, username: string, name: string) {
  const context = await browser.newContext({ locale: "sv-SE" })
  const page = await context.newPage()
  await visit(page, adminLink(username, name))
  await page.getByRole("button", { name: `Logga in som ${name}` }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  return { context, page }
}

async function writeOnWall(page: Page, text: string) {
  await page.getByRole("textbox", { name: /Klottra på/ }).fill(text)
  await page.getByRole("button", { name: "Klottra!" }).click()
}

test("admin creates the birthday person; friends fill the wall while the banner counts", async ({
  browser,
}) => {
  const { context, page } = await loginAs(browser, "bp_admin", "Bo Admin")

  await visit(page, "/admin")
  await page.getByRole("link", { name: /Födelsedagsbarnet/ }).click()
  await page.getByLabel("Namn", { exact: true }).fill("Freda Födelsedag")
  await page.getByLabel("Användarnamn", { exact: true }).fill("freda")
  await page.getByRole("button", { name: "Spara" }).click()
  await expect(toast(page, "Tjoho! Profilen är skapad.")).toBeVisible()

  // The seeding banner shows up for everyone (cached up to 30 s, so reload a new page).
  await visit(page, "/members")
  const banner = page.getByRole("complementary", { name: "Födelsedagsbarnet" })
  await expect(banner).toContainText(
    "Fredahead öppnar snart för Freda Födelsedag",
  )

  // The placeholder has a wall anyone can write on.
  await banner
    .getByRole("link", { name: "Klottra på Freda Födelsedags vägg" })
    .click()
  await expect(page).toHaveURL("/u/freda")
  await expect(
    page.getByText("Freda Födelsedag har inte kommit hit än"),
  ).toBeVisible()
  await writeOnWall(
    page,
    "Grattis Freda! 🎂\nKolla https://example.com och @bp_admin",
  )

  // Wall posts are the articles with an s-<id> anchor (OPUI Callouts are <article>s too).
  const post = page.locator('article[id^="s-"]').first()
  await expect(post).toContainText("Grattis Freda! 🎂")
  await expect(
    post.getByRole("link", { name: "https://example.com" }),
  ).toHaveAttribute("rel", /noopener/)
  await expect(post.getByRole("link", { name: "@bp_admin" })).toHaveAttribute(
    "href",
    "/u/bp_admin",
  )
  await context.close()
})

test("invites warn about the surprise and work end to end", async ({
  browser,
}) => {
  const { context, page } = await loginAs(browser, "inviter_p", "Ivar Inbjud")
  await visit(page, "/invites")
  await expect(
    page.getByText("Bjud inte in Freda Födelsedag! 🤫"),
  ).toBeVisible()

  await page.getByLabel(/Vem ska få länken/).fill("Till Saga")
  await page.getByRole("button", { name: "Fixa en inbjudningslänk" }).click()
  const link = await page
    .getByRole("textbox", { name: "Din nya länk" })
    .inputValue()
  expect(link).toMatch(/\/invite\/[\w-]{43}$/)
  await expect(
    page.getByRole("listitem").filter({ hasText: "Till Saga" }),
  ).toContainText("Väntar…")

  // Saga signs up with the link.
  const saga = await browser.newContext({ locale: "sv-SE" })
  const sagaPage = await saga.newPage()
  await virtualAuthenticator(saga, sagaPage)
  await visit(sagaPage, link)
  await sagaPage.getByLabel("Ditt namn").fill("Saga Svensson")
  await sagaPage
    .getByRole("button", { name: "Skapa konto med passkey" })
    .click()
  await expect(
    sagaPage.getByRole("heading", { name: "Tjena Saga Svensson!" }),
  ).toBeVisible()

  // Saga's profile says who invited her, and the members list has everyone.
  await visit(sagaPage, "/u/saga_svensson")
  await expect(sagaPage.getByText("Inbjuden av")).toBeVisible()
  await expect(
    sagaPage.getByRole("link", { name: "Ivar Inbjud" }),
  ).toHaveAttribute("href", "/u/inviter_p")
  await visit(sagaPage, "/members")
  await expect(
    sagaPage.getByRole("main").getByRole("link", { name: /Freda Födelsedag/ }),
  ).toContainText("Har inte kikat in än")

  // A plain member can't delete someone else's post on someone else's wall.
  await visit(sagaPage, "/u/freda")
  const firstPost = sagaPage.locator('article[id^="s-"]').first()
  await expect(firstPost).toBeVisible()
  await expect(
    firstPost.getByRole("button", { name: /Fler finesser/ }),
  ).toHaveCount(0)

  await page.reload()
  await expect(
    page.getByRole("listitem").filter({ hasText: "Till Saga" }),
  ).toContainText("Använd av Saga Svensson")
  await saga.close()
  await context.close()
})

test("members edit their profile and delete their own wall posts", async ({
  browser,
}) => {
  const { context, page } = await loginAs(browser, "editor_p", "Eda Redig")
  // Edited right on the profile: the card turns into the form and back.
  await visit(page, "/u/editor_p")
  await page.getByRole("link", { name: "Redigera profil" }).click()
  await expect(page).toHaveURL("/u/editor_p")
  await expect(page.getByLabel("Ditt namn")).toBeFocused()
  await page.getByRole("link", { name: "Avbryt" }).click()
  await expect(page.getByLabel("Presentation")).toHaveCount(0)
  await page.getByRole("link", { name: "Redigera profil" }).click()
  await page
    .getByLabel("Presentation")
    .fill("Jag gillar tårta.\nVän med @inviter_p")
  await page.getByLabel("Dag", { exact: true }).selectOption("3")
  await page.getByLabel("Månad", { exact: true }).selectOption("12")
  await page.getByRole("button", { name: "Spara" }).click()
  await expect(toast(page, "Sparat!")).toBeVisible()
  await expect(page).toHaveURL("/u/editor_p")
  await expect(page.getByLabel("Presentation")).toHaveCount(0)
  await expect(page.getByText("Fyller år 3 december 🎂")).toBeVisible()
  await expect(page.getByRole("link", { name: "@inviter_p" })).toBeVisible()

  await writeOnWall(page, "Mitt eget inlägg")
  const mine = page
    .locator('article[id^="s-"]')
    .filter({ hasText: "Mitt eget inlägg" })
  await expect(mine).toBeVisible()
  page.once("dialog", (dialog) => dialog.accept())
  await mine.getByRole("button", { name: /Fler finesser/ }).click()
  await mine.getByRole("button", { name: "Ta bort" }).click()
  await expect(
    page.locator('article[id^="s-"]').filter({ hasText: "Mitt eget inlägg" }),
  ).toHaveCount(0)

  // Accounts made by the admin-link script are admins: they can delete any post.
  await visit(page, "/u/freda")
  const theirs = page.locator('article[id^="s-"]').first()
  await theirs.getByRole("button", { name: /Fler finesser/ }).click()
  await expect(theirs.getByRole("button", { name: "Ta bort" })).toHaveCount(1)
  await context.close()
})
