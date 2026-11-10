import { type Browser, expect, type Page, test } from "@playwright/test"
import { adminLink, visit } from "./helpers.ts"

test.describe.configure({ mode: "serial" })

async function loginAs(browser: Browser, username: string, name: string) {
  const context = await browser.newContext({ locale: "sv-SE" })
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

test("a private conversation: unread badge, reply, seen, a reaction", async ({
  browser,
}) => {
  const anna = await loginAs(browser, "pm_anna", "Anna Brev")
  const bo = await loginAs(browser, "pm_bo", "Bo Brev")
  await visit(bo.page, "/")

  await visit(anna.page, "/u/pm_bo")
  await anna.page.getByRole("link", { name: /Skicka meddelande/ }).click()
  await expect(anna.page).toHaveURL("/messages/pm_bo")
  await anna.page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await anna.page
    .getByRole("textbox", { name: "Skriv till Bo Brev" })
    .fill("Hej Bo! Fika på fredag?")
  await anna.page.getByRole("button", { name: "Skicka" }).click()
  await expect(anna.page.getByText("Hej Bo! Fika på fredag?")).toBeVisible()
  await expect(
    anna.page.getByRole("textbox", { name: "Skriv till Bo Brev" }),
  ).toHaveValue("")

  // Bo's nav shows an unread conversation.
  await pollNow(bo.page)
  const messagesLink = bo.page
    .getByRole("navigation", { name: "Huvudmeny" })
    .getByRole("link", { name: /Meddelanden/ })
  await expect(messagesLink).toContainText("1 olästa")
  await messagesLink.click()
  await expect(bo.page.locator(".fh-unread")).toContainText("Anna Brev")
  await bo.page.getByRole("link", { name: /Anna Brev/ }).click()
  await expect(bo.page.getByText("Hej Bo! Fika på fredag?")).toBeVisible()
  await bo.page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  // Reading clears the badge.
  await expect(messagesLink).not.toContainText("olästa")

  // Bo reacts and replies; Anna's open thread picks it up and shows "Sett".
  const bubble = bo.page
    .locator('[id^="s-"]')
    .filter({ hasText: "Fika på fredag?" })
  await bubble.getByRole("button", { name: "Reagera" }).click()
  await bubble.getByRole("button", { name: "Hjärta", exact: true }).click()
  await expect(bubble.getByRole("button", { name: "Hjärta, 1" })).toBeVisible()
  await bo.page
    .getByRole("textbox", { name: "Skriv till Anna Brev" })
    .fill("Gärna! ☕")
  await bo.page.getByRole("button", { name: "Skicka" }).click()
  // Focus goes back to the text field, ready for the next message.
  await expect(
    bo.page.getByRole("textbox", { name: "Skriv till Anna Brev" }),
  ).toBeFocused()
  await expect(bo.page.getByText("Gärna! ☕", { exact: true })).toBeVisible()

  await anna.page.bringToFront()
  await expect(anna.page.getByText("Gärna! ☕", { exact: true })).toBeVisible({
    timeout: 15_000,
  })
  await expect(
    anna.page
      .locator('[id^="s-"]')
      .filter({ hasText: "Fika på fredag?" })
      .getByRole("button", { name: "Hjärta, 1" }),
  ).toBeVisible()
  await anna.page.reload()
  await expect(anna.page.getByText("Sett ✓")).toBeVisible()

  await anna.context.close()
  await bo.context.close()
})

test("a second press on send while the first is on its way sends nothing more", async ({
  browser,
}) => {
  const anna = await loginAs(browser, "pm_anna", "Anna Brev")
  await visit(anna.page, "/messages/pm_bo")

  // A slow connection: hold the answer until the test lets go.
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  let posts = 0
  await anna.page.route("**/messages/pm_bo?/send", async (route) => {
    posts += 1
    await held
    await route.continue()
  })

  const field = anna.page.getByRole("textbox", { name: "Skriv till Bo Brev" })
  const send = anna.page.getByRole("button", { name: "Skicka" })
  await field.fill("Bara en gång, tack")
  await send.click()
  await expect(send).toHaveAttribute("aria-disabled", "true")
  // Again, by pointer and from the keyboard (Enter on the button).
  await send.click({ force: true })
  await send.press("Enter")
  await anna.page.evaluate(() =>
    document
      .querySelector<HTMLFormElement>("form[data-sending]")
      ?.requestSubmit(),
  )

  release()
  await expect(anna.page.getByText("Bara en gång, tack")).toHaveCount(1)
  await expect(send).not.toHaveAttribute("aria-disabled")
  await expect(field).toHaveValue("")
  expect(posts).toBe(1)

  // And the form works again afterwards.
  await anna.page.unroute("**/messages/pm_bo?/send")
  await field.fill("En till går bra")
  await send.click()
  await expect(anna.page.getByText("En till går bra")).toBeVisible()
  await anna.context.close()
})
