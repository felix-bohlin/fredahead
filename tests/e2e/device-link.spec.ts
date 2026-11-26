import { type Browser, expect } from "@playwright/test"
import { test } from "./fixtures.ts"
import { adminLink, visit } from "./helpers.ts"

test.describe.configure({ mode: "serial" })

/** A phone that's already logged in (via a one-time link) as `username`. */
async function loggedInPhone(browser: Browser, username: string, name: string) {
  const phone = await browser.newContext({ locale: "sv-SE" })
  const page = await phone.newPage()
  await visit(page, adminLink(username, name))
  await page.getByRole("button", { name: `Logga in som ${name}` }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  return { phone, page }
}

test("the phone approves the computer, which gets logged in", async ({
  browser,
  page: computer,
}) => {
  const { phone, page } = await loggedInPhone(
    browser,
    "phone_e2e",
    "Petra Telefon",
  )

  await visit(computer, "/login")
  await computer.getByRole("link", { name: "Logga in med telefonen" }).click()
  await expect(computer).toHaveURL("/link")
  await computer.getByRole("button", { name: "Visa en kod" }).click()
  const code = (await computer.getByTestId("device-code").textContent())!.trim()
  expect(code).toMatch(/^[2-9A-Z]{3}-[2-9A-Z]{3}$/)
  await expect(computer.getByRole("figure", { name: /QR-kod/ })).toBeVisible()

  // On the phone: type the code (OPUI OneTimeCode), check the details, approve.
  await visit(page, "/approve")
  await page.getByLabel("Kod").fill(code.replace("-", ""))
  await page.getByRole("button", { name: "Fortsätt" }).click()
  await expect(page).toHaveURL(`/approve/${code.replace("-", "")}`)
  await expect(
    page.getByText("Vill du logga in som Petra Telefon"),
  ).toBeVisible()
  await expect(page.getByText(/Chrome/)).toBeVisible()
  await page.getByRole("button", { name: "Ja, godkänn" }).click()
  await expect(page.getByText("Klockrent! Datorn loggas in nu.")).toBeVisible()

  // The computer notices within a poll or two and lands on "save a passkey".
  await expect(computer).toHaveURL(/\/settings\/security\?new=1$/, {
    timeout: 10_000,
  })
  await expect(
    computer.getByRole("heading", { name: "Inloggning 🔑" }),
  ).toBeVisible()
  await visit(computer, "/")
  await expect(
    computer.getByRole("heading", { name: "Tjena Petra Telefon!" }),
  ).toBeVisible()

  // The code is used up.
  await visit(page, `/approve/${code.replace("-", "")}`)
  await expect(
    page.getByText("Den koden finns inte eller har gått ut."),
  ).toBeVisible()
  await phone.close()
})

test("denying on the phone keeps the computer logged out", async ({
  browser,
  page: computer,
}) => {
  const { phone, page } = await loggedInPhone(
    browser,
    "denier_e2e",
    "Dennis Nej",
  )

  await visit(computer, "/link")
  await computer.getByRole("button", { name: "Visa en kod" }).click()
  const code = (await computer.getByTestId("device-code").textContent())!
    .trim()
    .replace("-", "")

  await visit(page, `/approve/${code}`)
  await page.getByRole("button", { name: "Nej, neka" }).click()
  await expect(
    page.getByText("Nekat! Datorn loggas inte in. Bra koll!"),
  ).toBeVisible()

  // Shown, and announced through the page's status region.
  await expect(
    computer
      .getByRole("main")
      .getByRole("status")
      .filter({ hasText: "Stopp! Inloggningen nekades på telefonen." }),
  ).toHaveCount(1, { timeout: 10_000 })
  await visit(computer, "/settings/security")
  await expect(computer).toHaveURL(/\/login\?next=/)
  await phone.close()
})

test("a wrong code is refused", async ({ browser }) => {
  const { phone, page } = await loggedInPhone(
    browser,
    "wrong_code_e2e",
    "Vera Fel",
  )
  await visit(page, "/approve")
  await page.getByLabel("Kod").fill("ABCDEF")
  await page.getByRole("button", { name: "Fortsätt" }).click()
  await expect(
    page.getByText("Den koden finns inte eller har gått ut."),
  ).toBeVisible()
  await phone.close()
})
