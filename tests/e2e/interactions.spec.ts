import {
  type Browser,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test"
import { adminLink, toast, visit } from "./helpers.ts"

test.describe.configure({ mode: "serial" })

async function loginAs(
  browser: Browser,
  username: string,
  name: string,
  options: { javaScriptEnabled?: boolean } = {},
) {
  const context = await browser.newContext({ locale: "sv-SE", ...options })
  const page = await context.newPage()
  await page.goto(adminLink(username, name))
  await page.getByRole("button", { name: `Logga in som ${name}` }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  return { context, page }
}

/**
 * Playwright's "stable" check polls animation frames, which stall on pages
 * running without JavaScript, so clicks there skip it (the JS test covers
 * the same elements with full checks).
 */
const tap = (locator: Locator) => locator.click({ force: true })

const postWith = (page: Page, text: string) =>
  page.locator('article[id^="s-"]').filter({ hasText: text }).first()

test("react and comment with JavaScript; who reacted; owners tidy up", async ({
  browser,
}) => {
  const anna = await loginAs(browser, "rx_anna", "Anna Reakt")
  await anna.page.goto("/")
  await anna.page.getByLabel("Vad händer, Anna?").fill("Kalas på lördag!")
  await anna.page.getByRole("button", { name: "Publicera" }).click()
  await expect(postWith(anna.page, "Kalas på lördag!")).toBeVisible()

  const erik = await loginAs(browser, "rx_erik", "Erik Reakt")
  await erik.page.goto("/")
  const post = postWith(erik.page, "Kalas på lördag!")
  const bar = post.locator("form.ui-reactions").first()

  // Pick 🎂 from the menu: a pressed pill with a count appears.
  await bar.getByRole("button", { name: "Reagera" }).click()
  await bar.getByRole("button", { name: "Tårta", exact: true }).click()
  const cake = bar.getByRole("button", { name: "Tårta, 1" })
  await expect(cake).toHaveAttribute("aria-pressed", "true")
  await expect(bar.getByRole("status")).toHaveText("Du reagerade med Tårta.")

  // Pressing the pill again (keyboard) takes it back; focus stays in the bar.
  await cake.focus()
  await erik.page.keyboard.press("Enter")
  await expect(bar.getByRole("button", { name: /^Tårta/ })).toHaveCount(0)
  await expect(bar.getByRole("button", { name: "Reagera" })).toBeFocused()
  await expect(bar.getByRole("group", { name: "Reaktioner" })).toBeVisible()
  await bar.getByRole("button", { name: "Reagera" }).click()
  await bar.getByRole("button", { name: "Gilla", exact: true }).click()
  await expect(bar.getByRole("button", { name: "Gilla, 1" })).toHaveAttribute(
    "aria-pressed",
    "true",
  )

  // Toggling a pill with the keyboard keeps focus on it.
  await visit(anna.page, "/")
  const annaBar = postWith(anna.page, "Kalas på lördag!")
    .locator("form.ui-reactions")
    .first()
  await annaBar.getByRole("button", { name: "Gilla, 1" }).focus()
  await anna.page.keyboard.press("Enter")
  const liked = annaBar.getByRole("button", { name: "Gilla, 2" })
  await expect(liked).toHaveAttribute("aria-pressed", "true")
  await expect(liked).toBeFocused()
  // And back: Erik's like keeps the pill, and focus stays on it.
  await anna.page.keyboard.press("Enter")
  const unliked = annaBar.getByRole("button", { name: "Gilla, 1" })
  await expect(unliked).toHaveAttribute("aria-pressed", "false")
  await expect(unliked).toBeFocused()

  // A comment, and a reaction on the comment.
  await post
    .getByRole("textbox", { name: "Skriv en kommentar" })
    .fill("Jag kommer! 🎉")
  await post.getByRole("button", { name: "Kommentera" }).click()
  const comment = post
    .locator("li.fh-comment")
    .filter({ hasText: "Jag kommer!" })
  await expect(comment).toBeVisible()
  await expect(
    post.getByRole("textbox", { name: "Skriv en kommentar" }),
  ).toHaveValue("")
  const commentBar = comment.locator("form.ui-reactions")
  await commentBar.getByRole("button", { name: "Reagera" }).click()
  await commentBar.getByRole("button", { name: "Skratt", exact: true }).click()
  await expect(
    commentBar.getByRole("button", { name: "Skratt, 1" }),
  ).toBeVisible()

  // Who reacted?
  await post.getByRole("link", { name: "Vem reagerade?" }).click()
  await expect(
    erik.page.getByRole("heading", { name: "Reaktioner" }),
  ).toBeVisible()
  await expect(erik.page.getByRole("region", { name: "Gilla" })).toContainText(
    "Erik Reakt",
  )
  await erik.context.close()

  // Anna owns the post, so she can remove Erik's comment.
  await anna.page.reload()
  const annasPost = postWith(anna.page, "Kalas på lördag!")
  await expect(
    annasPost.getByRole("button", { name: "Gilla, 1" }),
  ).toHaveAttribute("aria-pressed", "false")
  const erikComment = annasPost
    .locator("li.fh-comment")
    .filter({ hasText: "Jag kommer!" })
  anna.page.once("dialog", (dialog) => dialog.accept())
  await erikComment.getByRole("button", { name: "Ta bort" }).click()
  await expect(toast(anna.page, "Kommentaren är borttagen.")).toBeVisible()
  await expect(annasPost.locator("li.fh-comment")).toHaveCount(0)
  await anna.context.close()
})

test("reactions and comments work without JavaScript", async ({ browser }) => {
  const writer = await loginAs(browser, "rx_writer", "Wilma Skriv")
  await writer.page.goto("/")
  await writer.page.getByLabel("Vad händer, Wilma?").fill("Utan JavaScript då?")
  await writer.page.getByRole("button", { name: "Publicera" }).click()
  await expect(postWith(writer.page, "Utan JavaScript då?")).toBeVisible()
  await writer.context.close()

  const olle = await loginAs(browser, "rx_nojs", "Olle Utan", {
    javaScriptEnabled: false,
  })
  await olle.page.goto("/")
  const post = postWith(olle.page, "Utan JavaScript då?")
  const bar = post.locator("form.ui-reactions").first()
  // The picker opens with the browser's own popover commands.
  await bar.getByRole("button", { name: "Reagera" }).click()
  // Playwright's stability check stalls on the opening menu when the page has
  // no JavaScript (it is stable; see the JS test), so skip that check here.
  await bar
    .getByRole("button", { name: "Hjärta", exact: true })
    .click({ force: true })
  await expect(olle.page).toHaveURL(/\/#s-\d+$/)
  await expect(
    postWith(olle.page, "Utan JavaScript då?").getByRole("button", {
      name: "Hjärta, 1",
    }),
  ).toHaveAttribute("aria-pressed", "true")

  const again = postWith(olle.page, "Utan JavaScript då?")
  await again
    .getByRole("textbox", { name: "Skriv en kommentar" })
    .fill("Funkar fint!")
  await tap(again.getByRole("button", { name: "Kommentera" }))
  await expect(
    postWith(olle.page, "Utan JavaScript då?")
      .locator("li.fh-comment")
      .filter({ hasText: "Funkar fint!" }),
  ).toBeVisible()
  await olle.context.close()
})
