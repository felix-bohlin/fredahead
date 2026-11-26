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

async function press(page: Page, path: string, button: string) {
  await visit(page, path)
  await page.getByRole("button", { name: button }).click()
}

test("Salman drops Mudasir for Erik: the meme card and a 💔", async ({
  browser,
}) => {
  const salman = await loginAs(browser, "bf_salman", "Salman Salt")
  const mudasir = await loginAs(browser, "bf_mudasir", "Mudasir Mint")
  const erik = await loginAs(browser, "bf_erik", "Erik Ek")

  // Friends first.
  await press(salman.page, "/u/bf_mudasir", "Adda som vän")
  await press(mudasir.page, "/u/bf_salman", "Ja, gärna!")
  await press(salman.page, "/u/bf_erik", "Adda som vän")
  await press(erik.page, "/u/bf_salman", "Ja, gärna!")

  // Salman and Mudasir become best friends.
  await press(salman.page, "/u/bf_mudasir", "Bli bästisar? 💖")
  await expect(toast(salman.page, "Bästisförfrågan skickad! 💌")).toBeVisible()
  await visit(mudasir.page, "/u/bf_salman")
  await expect(
    mudasir.page.getByText("Åh! Salman Salt vill bli din bästis! 💖"),
  ).toBeVisible()
  await mudasir.page.getByRole("button", { name: "Ja, gärna!" }).click()
  await expect(mudasir.page.getByText("Ni är bästisar 4ever 💖")).toBeVisible()
  await expect(mudasir.page.getByText("Bästis: Mudasir Mint 💖")).toBeVisible()

  // Erik asks; Salman is warned whom he'd drop, and accepts anyway.
  await press(erik.page, "/u/bf_salman", "Bli bästisar? 💖")
  await expect(
    erik.page.getByText(
      "Salman Salt är bästis med Mudasir Mint just nu – men vem vet? ;)",
    ),
  ).toBeVisible()
  await visit(salman.page, "/u/bf_erik")
  await expect(
    salman.page.getByText("Obs! Då slutar du vara bästis med Mudasir Mint."),
  ).toBeVisible()
  await salman.page.getByRole("button", { name: "Ja, gärna!" }).click()
  await expect(salman.page.getByText("Ni är bästisar 4ever 💖")).toBeVisible()

  // The meme card in the feed.
  await salman.page.goto("/?tab=events")
  const card = salman.page.locator(".fh-meme").first()
  await expect(card).toContainText("Salman Salt har skaffat en ny bästis!")
  await expect(card.locator(".fh-meme-line").first()).toHaveText(
    "Friendship ended with Mudasir",
  )
  await expect(card.locator(".fh-meme-line").nth(1)).toHaveText(
    "Now Erik is my best friend",
  )

  // Mudasir hears about it.
  await mudasir.page.goto("/notifications")
  await expect(mudasir.page.locator(".fh-notifications")).toContainText(
    "💔 Snyft! Salman Salt är inte längre din bästis",
  )

  for (const person of [salman, mudasir, erik]) await person.context.close()
})
