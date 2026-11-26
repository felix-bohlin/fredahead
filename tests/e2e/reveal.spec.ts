import { type Browser, expect } from "@playwright/test"
import { test } from "./fixtures.ts"
import { PORT } from "../../playwright.config.ts"
import { adminLink, toast, virtualAuthenticator, visit } from "./helpers.ts"

test.describe.configure({ mode: "serial" })

async function loginAs(
  browser: Browser,
  username: string,
  name: string,
  fakeNow?: number,
) {
  const context = await browser.newContext({ locale: "sv-SE" })
  if (fakeNow)
    await context.addCookies([
      {
        name: "fh_now",
        value: String(fakeNow),
        url: `http://localhost:${PORT}`,
      },
    ])
  const page = await context.newPage()
  await page.goto(adminLink(username, name))
  await page.getByRole("button", { name: `Logga in som ${name}` }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  return { context, page }
}

// 09:00 in Stockholm on the big day.
const REVEAL_MORNING = Date.UTC(2026, 11, 3, 8)

test("birthdays: a banner and a crown on the day (rehearsed with a fake clock)", async ({
  browser,
}) => {
  const lisa = await loginAs(browser, "bd_lisa", "Lisa Kalas")
  await visit(lisa.page, "/settings/profile")
  await lisa.page.getByLabel("Dag", { exact: true }).selectOption("24")
  await lisa.page.getByLabel("Månad", { exact: true }).selectOption("12")
  await lisa.page.getByRole("button", { name: "Spara" }).click()
  await expect(toast(lisa.page, "Sparat!")).toBeVisible()

  const christmasEve = Date.UTC(2026, 11, 24, 9)
  const olle = await loginAs(browser, "bd_olle", "Olle Gäst", christmasEve)
  await visit(olle.page, "/")
  const banner = olle.page.getByRole("complementary", {
    name: "Födelsedag idag",
  })
  await expect(banner).toContainText("Lisa Kalas fyller år idag!")
  await banner.getByRole("link", { name: /Klottra på väggen/ }).click()
  await expect(olle.page).toHaveURL("/u/bd_lisa")
  await expect(olle.page.getByText("Fyller år idag! Hurra!")).toBeVisible()

  // Any other day: nothing.
  await visit(lisa.page, "/")
  await expect(
    lisa.page.getByRole("complementary", { name: "Födelsedag idag" }),
  ).toHaveCount(0)
  await lisa.context.close()
  await olle.context.close()
})

test("the reveal: the card's link, a passkey, the splash, and everyone is told", async ({
  browser,
}) => {
  const admin = await loginAs(browser, "rv_admin", "Rut Admin", REVEAL_MORNING)

  // The birthday person exists (created here if this file runs alone).
  await visit(admin.page, "/admin/bp")
  if (await admin.page.getByLabel("Namn", { exact: true }).count()) {
    await admin.page
      .getByLabel("Namn", { exact: true })
      .fill("Freda Födelsedag")
    await admin.page.getByLabel("Användarnamn", { exact: true }).fill("freda")
    // The profile form comes first; the big day's form has its own.
    await admin.page.getByRole("button", { name: "Spara" }).first().click()
    await expect(toast(admin.page, /Profilen är skapad|Sparat/)).toBeVisible()
  }

  // Launch day is set in advance; here it's also their birthday.
  await admin.page.getByLabel("Datum").fill("2026-12-03")
  await admin.page.getByLabel("Dag", { exact: true }).selectOption("3")
  await admin.page.getByLabel("Månad", { exact: true }).selectOption("12")
  await admin.page
    .getByRole("form", { name: "Den stora dagen!" })
    .getByRole("button", { name: "Spara" })
    .click()
  await expect(toast(admin.page, "Den stora dagen är sparad! 🎁")).toBeVisible()

  // On the day, the whole site says so.
  await expect(
    admin.page.getByRole("complementary", { name: "Födelsedag", exact: true }),
  ).toContainText("Idag fyller Freda år! Hurra hurra hurra!")

  // The card: a one-time link and a printable page with its QR code.
  const make = admin.page.getByRole("button", {
    name: /Fixa kortet|Gör ett nytt kort/,
  })
  admin.page.once("dialog", (dialog) => dialog.accept())
  await make.click()
  await expect(toast(admin.page, "Tjoho, kortet är klart!")).toBeVisible()
  const link = await admin.page
    .getByRole("textbox", { name: "Länken på kortet" })
    .inputValue()
  expect(link).toMatch(/\/claim\/[\w-]{43}$/)
  const token = link.split("/claim/")[1]
  await visit(admin.page, `/admin/bp/card#${token}`)
  await expect(
    admin.page.getByRole("heading", { name: "Grattis grattis, Freda!" }),
  ).toBeVisible()
  await expect(
    admin.page
      .getByRole("figure", { name: "QR-kod till din inbjudan" })
      .locator("svg"),
  ).toBeVisible()

  // Freda scans the card.
  const freda = await browser.newContext({ locale: "sv-SE" })
  // Their phone is on the same (rehearsed) day: launch day is their birthday.
  await freda.addCookies([
    {
      name: "fh_now",
      value: String(REVEAL_MORNING),
      url: `http://localhost:${PORT}`,
    },
  ])
  const fredaPage = await freda.newPage()
  await virtualAuthenticator(freda, fredaPage)
  await visit(fredaPage, `/claim/${token}`)
  await expect(
    fredaPage.getByRole("heading", { name: "Tjena Freda Födelsedag! 🎉" }),
  ).toBeVisible()
  await fredaPage.getByRole("button", { name: "Kom in!" }).click()
  await expect(fredaPage).toHaveURL("/reveal")
  await expect(
    fredaPage.getByRole("heading", {
      name: "Hurra! Grattis på födelsedagen, Freda!",
    }),
  ).toBeVisible()
  // Co-admin, and the seeding banner is gone.
  await expect(
    fredaPage.getByRole("link", { name: "Admin" }).first(),
  ).toBeVisible()
  await expect(fredaPage.locator(".fh-seeding")).toHaveCount(0)
  await fredaPage.getByRole("link", { name: /Kika på din vägg/ }).click()
  await expect(fredaPage).toHaveURL("/u/freda")

  // Everyone hears about it.
  await visit(admin.page, "/notifications")
  await expect(
    admin.page.getByRole("link", { name: /Freda Födelsedag är äntligen här!/ }),
  ).toBeVisible()

  // The card works once.
  const again = await browser.newContext({ locale: "sv-SE" })
  const againPage = await again.newPage()
  await visit(againPage, `/claim/${token}`)
  await expect(
    againPage.getByRole("heading", { name: "Hoppsan!" }),
  ).toBeVisible()

  await again.close()
  await freda.close()
  await admin.context.close()
})
