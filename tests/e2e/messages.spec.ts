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

test("a private conversation: unread badge, reply, seen, a reaction", async ({
  browser,
}) => {
  const anna = await loginAs(browser, "pm_anna", "Anna Brev")
  const bo = await loginAs(browser, "pm_bo", "Bo Brev")
  await visit(bo.page, "/")

  await visit(anna.page, "/u/pm_bo")
  await anna.page.getByRole("link", { name: /Skicka meddis/ }).click()
  await expect(anna.page).toHaveURL("/messages/pm_bo")
  await anna.page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await anna.page
    .getByRole("textbox", { name: "Skriv till Bo Brev" })
    .fill("Hej Bo! Fika på fredag?")
  await anna.page.getByRole("button", { name: "Skicka" }).click()
  await expect(
    chat(anna.page).getByText("Hej Bo! Fika på fredag?"),
  ).toBeVisible()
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
  const inbox = bo.page.getByRole("region", { name: "Meddelanden" })
  await expect(inbox.locator("a[data-unread]")).toContainText("Anna Brev")
  await inbox.getByRole("link", { name: /Anna Brev/ }).click()
  await expect(chat(bo.page).getByText("Hej Bo! Fika på fredag?")).toBeVisible()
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
  await expect(
    chat(bo.page).getByText("Gärna! ☕", { exact: true }),
  ).toBeVisible()

  await anna.page.bringToFront()
  await expect(
    chat(anna.page).getByText("Gärna! ☕", { exact: true }),
  ).toBeVisible({
    timeout: 15_000,
  })
  await expect(
    anna.page
      .locator('[id^="s-"]')
      .filter({ hasText: "Fika på fredag?" })
      .getByRole("button", { name: "Hjärta, 1" }),
  ).toBeVisible()
  await anna.page.reload()
  await expect(chat(anna.page).getByText("Sett ✓")).toBeVisible()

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
  await expect(chat(anna.page).getByText("Bara en gång, tack")).toHaveCount(1)
  await expect(send).not.toHaveAttribute("aria-disabled")
  await expect(field).toHaveValue("")
  expect(posts).toBe(1)

  // And the form works again afterwards.
  await anna.page.unroute("**/messages/pm_bo?/send")
  await field.fill("En till går bra")
  await send.click()
  await expect(chat(anna.page).getByText("En till går bra")).toBeVisible()
  await anna.context.close()
})

test("the header's messages popover: read and reply in place, then go to the inbox", async ({
  browser,
}) => {
  const cia = await loginAs(browser, "pm_cia", "Cia Kuvert")
  const dan = await loginAs(browser, "pm_dan", "Dan Kuvert")
  await visit(cia.page, "/messages/pm_dan")
  await cia.page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await cia.page
    .getByRole("textbox", { name: "Skriv till Dan Kuvert" })
    .fill("Tjena Dan, kollat in popovern?")
  await cia.page.getByRole("button", { name: "Skicka" }).click()
  await expect(
    chat(cia.page).getByText("Tjena Dan, kollat in popovern?"),
  ).toBeVisible()
  await cia.context.close()

  await visit(dan.page, "/")
  await dan.page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  const button = dan.page.getByRole("button", { name: "Meddelanden, 1 olästa" })
  await button.click()
  // The popover is named by its title: "Meddelanden", then whoever's open.
  await expect(
    dan.page.getByRole("dialog", { name: "Meddelanden" }),
  ).toBeVisible()
  const popover = dan.page.locator("#fh-pm-menu")
  const row = popover.getByRole("link", { name: /Cia Kuvert/ })
  await expect(row).toContainText("Tjena Dan")

  // A row opens the conversation inside the popover, without leaving the page.
  await row.click()
  await expect(dan.page).toHaveURL("/")
  await expect(
    dan.page.getByRole("dialog", { name: "Cia Kuvert" }),
  ).toBeVisible()
  await expect(
    popover.getByText("Tjena Dan, kollat in popovern?"),
  ).toBeVisible()
  // Reading it there clears the badge.
  await expect(
    dan.page.getByRole("button", { name: "Meddelanden", exact: true }),
  ).toBeVisible()

  // A quick reply from the popover.
  await popover
    .getByRole("textbox", { name: "Skriv till Cia Kuvert" })
    .fill("Japp, sjukt smidigt!")
  await popover.getByRole("button", { name: "Skicka" }).click()
  await expect(popover.getByText("Japp, sjukt smidigt!")).toBeVisible()
  await expect(dan.page).toHaveURL("/")

  // Back to the list, then on to the full inbox.
  await popover.getByRole("button", { name: "Tillbaka" }).click()
  await expect(popover.getByRole("link", { name: /Cia Kuvert/ })).toBeFocused()
  await popover.getByRole("link", { name: /Alla meddelanden/ }).click()
  await expect(dan.page).toHaveURL("/messages")
  await expect(popover).toBeHidden()
  await dan.context.close()
})

test("the chat view: start chats from the dialog and hop between them in place", async ({
  browser,
}) => {
  const eva = await loginAs(browser, "pm_eva", "Eva Snack")
  await loginAs(browser, "pm_fia", "Fia Snack").then((who) =>
    who.context.close(),
  )
  await loginAs(browser, "pm_gus", "Gus Snack").then((who) =>
    who.context.close(),
  )
  const page = eva.page
  await visit(page, "/messages")
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })

  // "Nytt snack" opens a dialog: search, pick a person, and the chat opens beside the inbox.
  await page.getByRole("button", { name: "Nytt snack" }).click()
  const dialog = page.getByRole("dialog", { name: "Nytt meddelande" })
  await dialog
    .getByRole("searchbox", { name: "Sök bland Fredaheadarna" })
    .fill("fia")
  await expect(dialog.getByRole("link", { name: /Gus Snack/ })).toHaveCount(0)
  await dialog.getByRole("link", { name: /Fia Snack/ }).click()
  await expect(page).toHaveURL("/messages/pm_fia")
  await expect(dialog).toBeHidden()
  await expect(
    page.getByRole("heading", { name: "Fia Snack", level: 1 }),
  ).toBeVisible()
  // Enter sends.
  const toFia = page.getByRole("textbox", { name: "Skriv till Fia Snack" })
  await toFia.fill("Hej Fia!")
  await toFia.press("Enter")
  await expect(chat(page).getByText("Hej Fia!")).toBeVisible()
  await expect(toFia).toHaveValue("")

  await page.getByRole("button", { name: "Nytt snack" }).click()
  await dialog.getByRole("link", { name: /Gus Snack/ }).click()
  await expect(page).toHaveURL("/messages/pm_gus")
  const toGus = page.getByRole("textbox", { name: "Skriv till Gus Snack" })
  await toGus.fill("Tjena Gus!")
  await page.getByRole("button", { name: "Skicka" }).click()
  await expect(chat(page).getByText("Tjena Gus!")).toBeVisible()

  // Both are in the inbox beside the chat; one click goes back to Fia's.
  const inbox = page.getByRole("region", { name: "Meddelanden" })
  await inbox.getByRole("link", { name: /Fia Snack/ }).click()
  await expect(page).toHaveURL("/messages/pm_fia")
  await expect(chat(page).getByText("Hej Fia!")).toBeVisible()
  await expect(inbox.getByRole("link", { name: /Fia Snack/ })).toHaveAttribute(
    "aria-current",
    "page",
  )

  // The details drawer turns the chat into a group, with Fia already ticked.
  await page.getByRole("button", { name: "Om snacket" }).click()
  const info = page.getByRole("dialog", { name: "Om snacket" })
  await info
    .getByRole("button", { name: "Gör en gruppchatt med Fia Snack" })
    .click()
  await expect(info).toBeHidden()
  const group = page.getByRole("dialog", { name: "Ny gruppchatt" })
  await expect(group.getByLabel("Fia Snack")).toBeChecked()
  await group.getByLabel("Gruppens namn").fill("Snackgänget")
  await group.getByRole("button", { name: "Skapa gruppen" }).click()
  // Too few: the problem shows in the dialog, nothing is lost.
  await expect(group.getByText(/Välj minst två personer/)).toBeVisible()
  await group.getByLabel("Gus Snack").check()
  await group.getByRole("button", { name: "Skapa gruppen" }).click()
  await expect(page).toHaveURL(/\/groups\/\d+$/)
  await expect(
    page.getByRole("heading", { name: "Snackgänget", level: 1 }),
  ).toBeVisible()
  await expect(inbox.getByRole("link", { name: /Snackgänget/ })).toBeVisible()
  await eva.context.close()
})

test("typing indicators, unread counts, the new-messages line and the jump button", async ({
  browser,
}) => {
  // Two people and two waits for the chat's 6 s refresh.
  test.setTimeout(90_000)
  const hugo = await loginAs(browser, "ty_hugo", "Hugo Skriv")
  const ida = await loginAs(browser, "ty_ida", "Ida Skriv")

  // Hugo writes three; Ida's inbox counts them.
  await visit(hugo.page, "/messages/ty_ida")
  const toIda = hugo.page.getByRole("textbox", { name: "Skriv till Ida Skriv" })
  for (const line of ["Ett", "Två", "Tre"]) {
    await toIda.fill(line)
    await toIda.press("Enter")
    await expect(chat(hugo.page).getByText(line, { exact: true })).toBeVisible()
  }
  await visit(ida.page, "/messages")
  const inbox = ida.page.getByRole("region", { name: "Meddelanden" })
  const row = inbox.getByRole("link", { name: /Hugo Skriv/ })
  await expect(row).toContainText("3 olästa")

  // Opening it: a line above the first unread one, and the count is gone.
  await row.click()
  await expect(ida.page).toHaveURL("/messages/ty_hugo")
  const divider = chat(ida.page).locator(".fh-new-divider")
  await expect(divider).toHaveText("Nytt sen sist!")
  await expect(divider.locator("+ li")).toContainText("Ett")
  await expect(row).not.toContainText("olästa")

  // Hugo types: Ida sees "Hugo Skriv skriver…" in the chat and in the inbox.
  await hugo.page.bringToFront()
  await toIda.pressSequentially("Vänta, jag skriver", { delay: 30 })
  await ida.page.bringToFront()
  await expect(
    ida.page.getByRole("status").filter({ hasText: "Hugo Skriv skriver…" }),
  ).toBeVisible({ timeout: 15_000 })
  await expect(row).toContainText("skriver…")
  // The dots are OPUI's typing bubble.
  await expect(chat(ida.page).locator(".ui-message.ui-typing")).toBeVisible()
  // Sending stops it.
  await hugo.page.bringToFront()
  await toIda.press("Enter")
  await ida.page.bringToFront()
  await expect(chat(ida.page).getByText("Vänta, jag skriver")).toBeVisible({
    timeout: 15_000,
  })
  await expect(ida.page.getByText("Hugo Skriv skriver…")).toHaveCount(0)
  await expect(row).not.toContainText("skriver…")

  // Ida, scrolled up to read, isn't yanked down: a button says what's new.
  const origin = new URL(hugo.page.url()).origin
  for (let i = 1; i <= 20; i++) {
    const response = await hugo.page.request.post("/messages/ty_ida?/send", {
      form: { body: `Rad ${i}` },
      headers: { origin, "x-sveltekit-action": "true" },
    })
    expect(response.ok()).toBe(true)
  }
  await expect(chat(ida.page).getByText("Rad 20", { exact: true })).toBeVisible(
    { timeout: 15_000 },
  )
  await chat(ida.page).evaluate((element) => element.scrollTo({ top: 0 }))
  await hugo.page.request.post("/messages/ty_ida?/send", {
    form: { body: "Hallå där uppe!" },
    headers: { origin, "x-sveltekit-action": "true" },
  })
  const jump = ida.page.getByRole("button", { name: "1 nytt meddelande ↓" })
  await expect(jump).toBeVisible({ timeout: 15_000 })
  await jump.click()
  await expect(chat(ida.page).getByText("Hallå där uppe!")).toBeInViewport()
  await expect(jump).toBeHidden()

  // The same long conversation in the header's panel: the bubbles scroll
  // between its header and reply box; the panel itself has nothing to scroll.
  await ida.page
    .getByRole("button", { name: "Meddelanden", exact: true })
    .click()
  const popover = ida.page.locator("#fh-pm-menu")
  await popover.getByRole("link", { name: /Hugo Skriv/ }).click()
  await expect(popover.getByText("Hallå där uppe!")).toBeVisible()
  expect(
    await popover.evaluate((panel) => panel.scrollHeight - panel.clientHeight),
    "the messages panel scrolls as a whole",
  ).toBeLessThanOrEqual(1)

  await hugo.context.close()
  await ida.context.close()
})

test("a message's sheet: hold or right-click a bubble to copy or delete it", async ({
  browser,
}) => {
  const ada = await loginAs(browser, "pm_ada", "Ada Ark")
  await loginAs(browser, "pm_ben", "Ben Bläck")
  await visit(ada.page, "/messages/pm_ben")
  await ada.page
    .getByRole("textbox", { name: "Skriv till Ben Bläck" })
    .fill("Ett meddelande att ångra")
  await ada.page.getByRole("button", { name: "Skicka" }).click()
  const bubble = chat(ada.page)
    .locator(".ui-message")
    .filter({ hasText: "Ett meddelande att ångra" })
  await expect(bubble).toBeVisible()
  // No "Ta bort" under the bubble: it's in the sheet.
  await expect(bubble.getByRole("button", { name: /^Ta bort/ })).toHaveCount(0)

  await bubble.locator(".ui-content").click({ button: "right" })
  const sheet = ada.page.getByRole("dialog", { name: /Meddelandet från/ })
  await expect(sheet).toBeVisible()
  await expect(sheet.getByRole("button", { name: "Kopiera" })).toBeVisible()
  ada.page.once("dialog", (dialog) => dialog.accept())
  await sheet.getByRole("button", { name: /^Ta bort/ }).click()
  await expect(sheet).toBeHidden()
  await expect(bubble).toHaveCount(0)

  // The keyboard's way in: the ··· under a bubble.
  await ada.page
    .getByRole("textbox", { name: "Skriv till Ben Bläck" })
    .fill("Ett till")
  await ada.page.getByRole("button", { name: "Skicka" }).click()
  await chat(ada.page)
    .getByRole("button", { name: /^Mer om meddelandet från/ })
    .last()
    .click()
  await expect(sheet).toBeVisible()
  await ada.context.close()
})

test("a Knuff shakes the other open chat, once, and not again right away", async ({
  browser,
}) => {
  const anna = await loginAs(browser, "kn_anna", "Anna Knuff")
  const bo = await loginAs(browser, "kn_bo", "Bo Knuff")

  // No Knuff before there's a conversation.
  await visit(anna.page, "/messages/kn_bo")
  const knuff = anna.page.getByRole("button", { name: "Knuff till Bo Knuff" })
  await expect(knuff).toHaveCount(0)
  await anna.page
    .getByRole("textbox", { name: "Skriv till Bo Knuff" })
    .fill("Hallå?")
  await anna.page.getByRole("button", { name: "Skicka" }).click()
  await expect(chat(anna.page).getByText("Hallå?")).toBeVisible()

  await visit(bo.page, "/messages/kn_anna")
  await knuff.click()
  await expect(
    toast(anna.page, "Knuff skickad! Nu skakar det hos Bo Knuff 📳"),
  ).toBeVisible()

  // Bo's open chat feels it on its next refresh.
  await pollNow(bo.page)
  await expect(toast(bo.page, "Anna Knuff skickade en knuff! 📳")).toBeVisible({
    timeout: 15_000,
  })
  // And a line in both threads, not a message.
  await expect(
    chat(bo.page)
      .locator(".fh-group-line")
      .filter({ hasText: "Anna Knuff skickade en knuff! 📳" }),
  ).toBeVisible()
  await expect(
    chat(anna.page)
      .locator(".fh-group-line")
      .filter({ hasText: "Du skickade en knuff! 📳" }),
  ).toBeVisible()

  // Another one right away waits.
  await knuff.click()
  await expect(
    toast(anna.page, "Lugn i stormen! Vänta en liten stund innan nästa knuff."),
  ).toBeVisible()

  await anna.context.close()
  await bo.context.close()
})
