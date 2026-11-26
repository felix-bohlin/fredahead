import { expect } from "@playwright/test"
import { test } from "./fixtures.ts"
import {
  adminLink,
  inviteFrom,
  logOut,
  virtualAuthenticator,
  toast,
  visit,
} from "./helpers.ts"

test.describe.configure({ mode: "serial" })

test("members-only: anonymous visitors are sent to log in", async ({
  page,
}) => {
  await visit(page, "/settings/security")
  await expect(page).toHaveURL(/\/login\?next=%2Fsettings%2Fsecurity$/)
  await expect(
    page.getByRole("heading", { name: "Hallå där, logga in!" }),
  ).toBeVisible()
})

test("admin link → save a passkey → log out → log in with the passkey", async ({
  context,
  page,
}) => {
  const authenticator = await virtualAuthenticator(context, page)
  // A fresh account on a CI retry, so the passkey count starts at zero.
  const retry = test.info().retry
  const link = adminLink(
    retry ? `admin_e2e_r${retry}` : "admin_e2e",
    "Admin Testsson",
  )

  // The GET only shows a confirmation; nothing is used up by link previews.
  await visit(page, link)
  await page
    .getByRole("button", { name: "Logga in som Admin Testsson" })
    .click()
  await expect(page).toHaveURL(/\/settings\/security\?new=1$/)
  await expect(page.getByText("Du är inne med en engångslänk")).toBeVisible()

  await page
    .getByRole("button", { name: "Spara en passkey på den här enheten" })
    .click()
  await expect(toast(page, "Passkeyn är sparad! 🔑")).toBeVisible()
  expect(await authenticator.credentialCount()).toBe(1)
  await expect(
    page.getByRole("main").locator(".ui-list").first().locator("li"),
  ).toHaveCount(1)

  // The link is single-use.
  const reused = await context.newPage()
  await visit(reused, link)
  await expect(reused.getByText("redan använts")).toBeVisible()
  await reused.close()

  // Passkey autofill (conditional UI). Chromium's virtual authenticator answers
  // the autofill request by itself, so landing on /login logs straight back in;
  // a real browser waits for the person to pick their passkey from autofill.
  await logOut(page)
  await expect(page).toHaveURL("/")
  await expect(
    page.getByRole("heading", { name: "Tjena Admin Testsson!" }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Admin", exact: true }),
  ).toBeVisible()

  // The button, as in browsers without passkey autofill.
  await page.addInitScript(() => {
    PublicKeyCredential.isConditionalMediationAvailable = async () => false
  })
  await logOut(page)
  await expect(page).toHaveURL(/\/login$/)
  await page.getByRole("button", { name: "Logga in med passkey" }).click()
  await expect(page).toHaveURL("/")
  await expect(
    page.getByRole("heading", { name: "Tjena Admin Testsson!" }),
  ).toBeVisible()
})

test("invite → create an account with a passkey", async ({ context, page }) => {
  await virtualAuthenticator(context, page)
  adminLink("inviter_e2e", "Inga Inbjudare")
  const invite = inviteFrom("inviter_e2e")

  await visit(page, invite)
  await expect(page.getByText("Inga Inbjudare har bjudit in dig")).toBeVisible()
  await page.getByLabel("Ditt namn").fill("Lisa Larsson")
  // The username is suggested from the name.
  await expect(page.getByLabel("Användarnamn")).toHaveValue("lisa_larsson")
  await page.getByRole("button", { name: "Skapa konto med passkey" }).click()

  await expect(page).toHaveURL("/")
  await expect(
    page.getByRole("heading", { name: "Tjena Lisa Larsson!" }),
  ).toBeVisible()
  // Not an admin.
  await expect(
    page.getByRole("link", { name: "Admin", exact: true }),
  ).toHaveCount(0)

  // The invite is used up.
  await visit(page, invite)
  await expect(
    page.getByText("Aj då, den här inbjudan har redan använts."),
  ).toBeVisible()
})

test("taken usernames are refused before the passkey prompt", async ({
  context,
  page,
}) => {
  await virtualAuthenticator(context, page)
  adminLink("taken_e2e")
  const invite = inviteFrom("taken_e2e")

  await visit(page, invite)
  await page.getByLabel("Ditt namn").fill("Någon Annan")
  await page.getByLabel("Användarnamn").fill("taken_e2e")
  await page.getByRole("button", { name: "Skapa konto med passkey" }).click()
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Aj då, någon har redan snott det användarnamnet. Välj ett annat!",
  )
})

test("admins make login links for members (Select + Copy)", async ({
  context,
  page,
}) => {
  adminLink("member_e2e", "Mia Medlem")
  await visit(page, adminLink("links_admin", "Lars Länk"))
  await page.getByRole("button", { name: "Logga in som Lars Länk" }).click()
  await expect(page).toHaveURL(/\/settings\/security/)

  await visit(page, "/admin/login-links")
  await page
    .getByLabel("Bejb")
    .selectOption({ label: "Mia Medlem (@member_e2e)" })
  await page.getByRole("button", { name: "Fixa en länk" }).click()
  const field = page.getByRole("textbox", {
    name: "Här är länken till Mia Medlem:",
  })
  await expect(field).toHaveValue(/\/l\/[\w-]{43}$/)
  await expect(page.getByRole("button", { name: "Kopiera" })).toBeVisible()

  // The new link logs in as Mia.
  const link = await field.inputValue()
  const other = await context.browser()!.newContext({ locale: "sv-SE" })
  const mia = await other.newPage()
  await visit(mia, link)
  await expect(
    mia.getByRole("button", { name: "Logga in som Mia Medlem" }),
  ).toBeVisible()
  await other.close()
})

test("a link from the workflow asks for the passphrase", async ({ page }) => {
  const retry = test.info().retry
  const link = adminLink(
    retry ? `phrase_e2e_r${retry}` : "phrase_e2e",
    "Fras Testsson",
    { passphrase: "korv med bröd" },
  )
  await visit(page, link)
  const field = page.getByLabel("Lösenfras")
  await expect(field).toBeVisible()

  await field.fill("korv")
  await page.getByRole("button", { name: "Logga in som Fras Testsson" }).click()
  await expect(
    page.getByText("Nope, fel lösenfras. 4 försök kvar, sen är länken slut."),
  ).toBeVisible()

  await page.getByLabel("Lösenfras").fill("korv med bröd")
  await page.getByRole("button", { name: "Logga in som Fras Testsson" }).click()
  await expect(page).toHaveURL(/\/settings\/security\?new=1$/)
})

test("members can't open admin pages", async ({ page }) => {
  await visit(page, adminLink("plain_admin_check"))
  await page.getByRole("button", { name: /Logga in som/ }).click()
  // plain_admin_check was created as an admin by the script; make a member instead.
  const invite = inviteFrom("plain_admin_check")
  const member = await page.context().browser()!.newContext({ locale: "sv-SE" })
  const memberPage = await member.newPage()
  const cdp = await member.newCDPSession(memberPage)
  await cdp.send("WebAuthn.enable")
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })
  await visit(memberPage, invite)
  await memberPage.getByLabel("Ditt namn").fill("Vanlig Medlem")
  await memberPage
    .getByRole("button", { name: "Skapa konto med passkey" })
    .click()
  await expect(memberPage).toHaveURL("/")
  const response = await memberPage.goto("/admin/login-links")
  expect(response?.status()).toBe(404)
  await member.close()
})

test("the account menu switches language and remembers it on the account", async ({
  page,
}) => {
  await visit(page, adminLink("lang_e2e", "Lena Språk"))
  await page.getByRole("button", { name: "Logga in som Lena Språk" }).click()
  await visit(page, "/")
  await page.getByRole("button", { name: /^Kontomeny för/ }).click()
  await page.getByRole("button", { name: "English" }).click()
  await expect(
    page.getByRole("heading", { name: "Hey Lena Språk!" }),
  ).toBeVisible()
  await expect(page.locator("html")).toHaveAttribute("lang", "en")

  // A fresh browser (no language cookie, Swedish preference) gets English
  // after logging in, because it was saved on the account.
  const fresh = await page.context().browser()!.newContext({ locale: "sv-SE" })
  const other = await fresh.newPage()
  await visit(other, adminLink("lang_e2e"))
  await other.getByRole("button", { name: "Logga in som Lena Språk" }).click()
  await visit(other, "/")
  await expect(
    other.getByRole("heading", { name: "Hey Lena Språk!" }),
  ).toBeVisible()
  await expect(other.locator("html")).toHaveAttribute("lang", "en")
  await fresh.close()
})
