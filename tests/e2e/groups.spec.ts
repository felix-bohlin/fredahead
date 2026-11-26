import AxeBuilder from "@axe-core/playwright"
import { type Browser, expect, type Page } from "@playwright/test"
import { test } from "./fixtures.ts"
import { adminLink, toast, visit } from "./helpers.ts"

test.describe.configure({ mode: "serial" })

/** The open chat's messages (the inbox beside it repeats the newest line). */
const chat = (page: Page) => page.locator(".fh-chat-scroll")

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

test("a group chat: start it, talk, react, rename, leave", async ({
  browser,
}) => {
  const anna = await loginAs(browser, "gc_anna", "Anna Grupp")
  const erik = await loginAs(browser, "gc_erik", "Erik Grupp")
  const cia = await loginAs(browser, "gc_cia", "Cia Grupp")
  await visit(erik.page, "/")

  // Anna starts it from the inbox: a name and two people.
  await visit(anna.page, "/messages")
  await anna.page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await anna.page.getByRole("button", { name: /Fixa en gruppchatt/ }).click()
  const dialog = anna.page.getByRole("dialog", { name: "Ny gruppchatt" })
  await dialog.getByLabel("Gruppens namn").fill("Fikagänget")
  // The search narrows the list; ticked people stay ticked.
  await dialog.getByLabel("Sök bland Fredaheadarna").fill("grupp")
  await dialog.getByLabel("Erik Grupp").check()
  await dialog.getByLabel("Cia Grupp").check()
  await dialog.getByRole("button", { name: "Skapa gruppen" }).click()
  await expect(anna.page).toHaveURL(/\/groups\/\d+$/)
  const groupUrl = new URL(anna.page.url()).pathname
  await expect(
    anna.page.getByRole("heading", { name: "Fikagänget", level: 1 }),
  ).toBeVisible()
  await expect(
    chat(anna.page).getByText(
      "Anna Grupp drog igång gruppen med Erik Grupp och Cia Grupp",
    ),
  ).toBeVisible()

  await anna.page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await anna.page
    .getByRole("textbox", { name: "Skriv till Fikagänget" })
    .fill("Fika på fredag? @gc_erik")
  await anna.page.getByRole("button", { name: "Skicka" }).click()
  await expect(chat(anna.page).getByText("Fika på fredag?")).toBeVisible()

  // Erik: an unread conversation, a notification for being added and mentioned.
  await pollNow(erik.page)
  const messagesLink = erik.page
    .getByRole("navigation", { name: "Huvudmeny" })
    .getByRole("link", { name: /Meddelanden/ })
  await expect(messagesLink).toContainText("1 olästa")
  await visit(erik.page, "/notifications")
  await expect(
    erik.page.getByText("Anna Grupp drog med dig i gruppchatten Fikagänget"),
  ).toBeVisible()
  await erik.page
    .getByRole("link", { name: /Anna Grupp nämnde dig i en gruppchatt/ })
    .click()
  await expect(erik.page).toHaveURL(new RegExp(`${groupUrl}#s-\\d+$`))
  await expect(chat(erik.page).getByText("Fika på fredag?")).toBeVisible()
  await erik.page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await expect(messagesLink).not.toContainText("olästa")

  // A reaction; Anna hears about it, and sees Erik has read it.
  const bubble = erik.page
    .locator('[id^="s-"]')
    .filter({ hasText: "Fika på fredag?" })
  await bubble.getByRole("button", { name: "Reagera" }).click()
  await bubble.getByRole("button", { name: "Hjärta", exact: true }).click()
  await expect(bubble.getByRole("button", { name: "Hjärta, 1" })).toBeVisible()
  await visit(anna.page, groupUrl)
  await expect(chat(anna.page).getByText("Sett av Erik Grupp ✓")).toBeVisible()
  await visit(anna.page, "/notifications")
  await anna.page
    .getByRole("link", {
      name: /Erik Grupp reagerade med ❤️ på ditt meddelande/,
    })
    .click()
  await expect(anna.page).toHaveURL(new RegExp(`${groupUrl}#s-\\d+$`))

  // Accessibility of the group page (with the settings drawer open).
  await anna.page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await anna.page.getByRole("button", { name: "Gruppgrejer" }).click()
  await anna.page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running"),
  )
  const axe = await new AxeBuilder({ page: anna.page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze()
  expect(
    axe.violations
      .filter((v) => v.impact === "serious" || v.impact === "critical")
      .map(
        (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
      ),
  ).toEqual([])

  // Erik renames it; everyone sees a line.
  await erik.page.getByRole("button", { name: "Gruppgrejer" }).click()
  await erik.page.getByLabel("Gruppens namn").fill("Fredagsfika")
  await erik.page.getByRole("button", { name: "Byt namn" }).click()
  await expect(toast(erik.page, "Nytt namn, snyggt!")).toBeVisible()
  await expect(
    chat(erik.page).getByText("Erik Grupp döpte om gruppen till ”Fredagsfika”"),
  ).toBeVisible()

  // Cia leaves; it's gone from her inbox, and the others see a line.
  await visit(cia.page, groupUrl)
  await cia.page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await cia.page.getByRole("button", { name: "Gruppgrejer" }).click()
  cia.page.once("dialog", (dialog) => dialog.accept())
  await cia.page.getByRole("button", { name: "Lämna gruppen" }).click()
  await expect(cia.page).toHaveURL("/messages")
  await expect(cia.page.getByText("Fredagsfika")).toHaveCount(0)
  await visit(anna.page, groupUrl)
  await expect(
    chat(anna.page).getByText("Cia Grupp drog från gruppen"),
  ).toBeVisible()
  // Not a member: no such group.
  const gone = await cia.page.goto(groupUrl)
  expect(gone?.status()).toBe(404)

  for (const who of [anna, erik, cia]) await who.context.close()
})

test("a reaction on a private message links to the conversation", async ({
  browser,
}) => {
  const ana = await loginAs(browser, "pmn_ana", "Ana Pling")
  const ben = await loginAs(browser, "pmn_ben", "Ben Pling")
  await visit(ana.page, "/messages/pmn_ben")
  await ana.page
    .getByRole("textbox", { name: "Skriv till Ben Pling" })
    .fill("Pling!")
  await ana.page.getByRole("button", { name: "Skicka" }).click()
  await expect(chat(ana.page).getByText("Pling!")).toBeVisible()

  await visit(ben.page, "/messages/pmn_ana")
  const bubble = ben.page.locator('[id^="s-"]').filter({ hasText: "Pling!" })
  await bubble.getByRole("button", { name: "Reagera" }).click()
  await bubble.getByRole("button", { name: "Skratt", exact: true }).click()
  await expect(bubble.getByRole("button", { name: "Skratt, 1" })).toBeVisible()

  await visit(ana.page, "/notifications")
  await ana.page
    .getByRole("link", {
      name: /Ben Pling reagerade med 😂 på ditt meddelande/,
    })
    .click()
  await expect(ana.page).toHaveURL(/\/messages\/pmn_ben#s-\d+$/)
  for (const who of [ana, ben]) await who.context.close()
})
