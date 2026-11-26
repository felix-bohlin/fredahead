import {
  type Browser,
  devices,
  expect,
  type Locator,
  type Page,
} from "@playwright/test"
import { test } from "./fixtures.ts"
import { adminLink, visit } from "./helpers.ts"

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

async function pollNow(page: Page) {
  await page.bringToFront()
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  )
}

const shout = (scope: Locator | Page, text: string) =>
  scope.locator("li.fh-shout").filter({ hasText: text })

test("shout with an @mention picked from the autocomplete; drawer, dot and notification", async ({
  browser,
}) => {
  const gustav = await loginAs(browser, "sb_gustav", "Gustav Rop")
  const hanna = await loginAs(browser, "sb_hanna", "Hanna Rop")

  // Wide screens: the shoutbox sits beside the feed on the home page.
  await visit(hanna.page, "/")
  const side = hanna.page.getByRole("complementary", { name: /Megafonen/ })
  const field = side.getByRole("textbox", { name: "Skriv i Megafonen" })
  const send = side.getByRole("button", { name: "Shouta!" })
  const fill = () =>
    send.evaluate((button) => getComputedStyle(button).backgroundColor)
  const resting = await fill()
  await field.click()
  await field.pressSequentially("Hej @sb_g")
  const suggestions = hanna.page.getByRole("listbox", {
    name: "Polare att nämna",
  })
  await expect(
    suggestions.getByRole("option", { name: /Gustav Rop/ }),
  ).toHaveAttribute("aria-selected", "true")
  // The open suggestions don't make the send button after them look pressed.
  expect(await fill()).toBe(resting)
  await field.press("Enter")
  await expect(suggestions).toBeHidden()
  await expect(field).toHaveValue("Hej @sb_gustav ")
  await field.pressSequentially("kolla här!")
  await send.click()
  await expect(shout(side, "Hej @sb_gustav kolla här!")).toBeVisible()
  // The mention is a link with a box of its own (focus ring included).
  const mention = shout(side, "kolla här!").getByRole("link", {
    name: "@sb_gustav",
  })
  await expect(mention).toHaveCSS("display", "inline")
  await expect(field).toHaveValue("")

  // Elsewhere: the header's 📣, with a dot for news, opens it in a drawer.
  await visit(gustav.page, "/members")
  await pollNow(gustav.page)
  const button = gustav.page.getByRole("link", { name: /Megafonen/ })
  await expect(button).toHaveAccessibleName(/nytt i Megafonen/)
  await button.click()
  const drawer = gustav.page.getByRole("dialog", { name: /Megafonen/ })
  const fromHanna = shout(drawer, "kolla här!")
  await expect(fromHanna).toBeVisible()
  await expect(
    fromHanna.getByRole("link", { name: "@sb_gustav" }),
  ).toHaveAttribute("href", "/u/sb_gustav")
  await drawer
    .getByRole("textbox", { name: "Skriv i Megafonen" })
    .fill("Tjena Hanna!")
  await drawer.getByRole("button", { name: "Shouta!" }).click()
  await expect(shout(drawer, "Tjena Hanna!")).toBeVisible()
  await drawer.getByRole("button", { name: "Stäng" }).click()
  // Seen: the dot is gone.
  await expect(button).not.toHaveAccessibleName(/nytt i Megafonen/)

  // Hanna's open side column picks up Gustav's reply on its own.
  await hanna.page.bringToFront()
  await expect(shout(side, "Tjena Hanna!")).toBeVisible({ timeout: 20_000 })

  // The mention is a notification that leads to the shout.
  await visit(gustav.page, "/notifications")
  await gustav.page
    .getByRole("link", { name: /Hanna Rop gav dig en shout-out i Megafonen/ })
    .click()
  await expect(gustav.page).toHaveURL(/\/shouts#shout-\d+$/)
  await expect(shout(gustav.page, "kolla här!")).toBeVisible()

  // Authors can take their shouts back.
  gustav.page.once("dialog", (dialog) => dialog.accept())
  await shout(gustav.page, "Tjena Hanna!")
    .getByRole("button", { name: "Ta bort" })
    .click()
  await expect(shout(gustav.page, "Tjena Hanna!")).toHaveCount(0)

  await gustav.context.close()
  await hanna.context.close()
})

test("on a phone: just the megaphone, and a tap outside the drawer only closes it", async ({
  browser,
}) => {
  const context = await browser.newContext({
    ...devices["Pixel 7"],
    locale: "sv-SE",
  })
  const page = await context.newPage()
  await page.goto(adminLink("sb_phone", "Pia Telefon"))
  await page.getByRole("button", { name: "Logga in som Pia Telefon" }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  await visit(page, "/members")

  // The header's button keeps its name, but shows only the emoji: a small circle.
  const button = page.getByRole("link", { name: /Megafonen/ })
  const size = (await button.boundingBox())!
  expect(size.width).toBeLessThan(64)
  expect(Math.abs(size.width - size.height)).toBeLessThan(1)
  // Not on the primary pink: the megaphone is orange too, and got lost.
  const colors = await button.evaluate((element) => {
    const probe = document.createElement("span")
    probe.style.backgroundColor = "var(--ui-primary)"
    element.after(probe)
    const primary = getComputedStyle(probe).backgroundColor
    probe.remove()
    return { fill: getComputedStyle(element).backgroundColor, primary }
  })
  expect(colors.fill).not.toBe(colors.primary)

  await button.tap()
  const drawer = page.getByRole("dialog", { name: /Megafonen/ })
  await expect(shout(drawer, "kolla här!")).toBeVisible()

  // A tap outside, right on the header's link home: the drawer closes, and
  // the link under the finger isn't followed.
  const brand = page.locator(".fh-shell-header a.fh-brand")
  const at = (await brand.boundingBox())!
  await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2)
  await expect(drawer).toBeHidden()
  await page.waitForTimeout(600)
  await expect(page).toHaveURL(/\/members$/)

  // After that a tap is a tap again.
  await brand.tap()
  await expect(page).toHaveURL(/\/$/)
  await context.close()
})

test("the shoutbox works without JavaScript", async ({ browser }) => {
  const ivar = await loginAs(browser, "sb_nojs", "Ivar Utan", {
    javaScriptEnabled: false,
  })
  await ivar.page.goto("/members")
  await ivar.page
    .getByRole("link", { name: /Megafonen/ })
    .click({ force: true })
  await expect(ivar.page).toHaveURL("/shouts")
  await expect(shout(ivar.page, "kolla här!")).toBeVisible()
  await ivar.page
    .getByRole("textbox", { name: "Skriv i Megafonen" })
    .fill("Hej från en gammal webbläsare")
  await ivar.page
    .getByRole("button", { name: "Shouta!" })
    .click({ force: true })
  await expect(shout(ivar.page, "Hej från en gammal webbläsare")).toBeVisible()
  await ivar.context.close()
})
