import { expect, type Locator } from "@playwright/test"
import { test } from "./fixtures.ts"
import { adminLink, toast, visit } from "./helpers.ts"

/** Relative luminance (0 black – 1 white) of an element's background, via a canvas. */
async function backgroundLuminance(locator: Locator) {
  return locator.evaluate((element) => {
    const color = getComputedStyle(element).backgroundColor
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = 1
    const context = canvas.getContext("2d")!
    context.fillStyle = color
    context.fillRect(0, 0, 1, 1)
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data
    const channel = (value: number) => {
      const c = value / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
  })
}

test("a dark, blue, pixel-font profile on a light site (and the cssTarget guard)", async ({
  browser,
}) => {
  const context = await browser.newContext({
    locale: "sv-SE",
    colorScheme: "light",
  })
  const page = await context.newPage()
  await page.goto(adminLink("th_julia", "Julia Tema"))
  await page.getByRole("button", { name: "Logga in som Julia Tema" }).click()
  await expect(page).toHaveURL(/\/settings\/security/)

  await visit(page, "/settings/theme")
  await page.getByRole("radio", { name: "Blå" }).check()
  await page.getByRole("radio", { name: "Alltid mörkt" }).check()
  await page.getByRole("radio", { name: "Press Start 2P" }).check()
  await page.getByRole("radio", { name: /Glansig/ }).check()
  // The preview follows along before saving.
  const preview = page.getByRole("region", { name: "Förhandsvisning" })
  expect(await backgroundLuminance(preview)).toBeLessThan(0.1)
  await page.getByRole("button", { name: "Spara tema" }).click()
  await expect(toast(page, "Snyggt! Temat är sparat!")).toBeVisible()

  await visit(page, "/u/th_julia")
  const profile = page.locator("main[data-theme-scope]")
  await expect(profile).toHaveClass(/ui-dark/)
  // The guard: `.ui-dark` on part of a light page only works while Vite keeps
  // light-dark() (build.cssTarget). If it gets lowered, this turns light.
  expect(await backgroundLuminance(profile)).toBeLessThan(0.1)
  expect(await backgroundLuminance(page.locator("body"))).toBeGreaterThan(0.6)
  // The heading font and the color made it through.
  await expect(profile.getByRole("heading", { level: 1 })).toHaveCSS(
    "font-family",
    /Press Start 2P/,
  )
  expect(
    await profile.evaluate((element) =>
      getComputedStyle(element).getPropertyValue("--ui-palette-source").trim(),
    ),
  ).toBe("#4f6ef7")

  // Back to the site's look.
  await visit(page, "/settings/theme")
  page.once("dialog", (dialog) => dialog.accept())
  await page.getByRole("button", { name: "Tillbaka till sajtens look" }).click()
  await expect(
    toast(page, "Klart! Profilen har sajtens vanliga utseende igen."),
  ).toBeVisible()
  await visit(page, "/u/th_julia")
  await expect(page.locator("main[data-theme-scope]")).toHaveCount(0)
  await context.close()
})

test("the account menu switch turns the site dark and back, and remembers it", async ({
  browser,
}) => {
  const context = await browser.newContext({
    locale: "sv-SE",
    colorScheme: "light",
  })
  const page = await context.newPage()
  await page.goto(adminLink("th_natt", "Nils Natt"))
  await page.getByRole("button", { name: "Logga in som Nils Natt" }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  await visit(page, "/")

  const menu = page.getByRole("button", { name: /^Kontomeny för/ })
  const toggle = page
    .locator("#fh-account-menu")
    .getByRole("switch", { name: "Mörkt läge" })
  const body = page.locator("body")
  await menu.click()
  await expect(toggle).not.toBeChecked()
  expect(await backgroundLuminance(body)).toBeGreaterThan(0.5)

  // Right away, without a request (the menu stays open), and still dark
  // after a reload.
  await toggle.click()
  await expect(toggle).toBeChecked()
  await expect(page.locator("html")).toHaveClass(/\bui-dark\b/)
  expect(await backgroundLuminance(body)).toBeLessThan(0.1)
  await page.reload()
  await expect(page.locator("html")).toHaveClass(/\bui-dark\b/)
  await menu.click()
  await expect(toggle).toBeChecked()

  // Without JavaScript the switch is part of a form: Spara posts it, and it
  // comes back light.
  const nojs = await browser.newContext({
    locale: "sv-SE",
    javaScriptEnabled: false,
    storageState: await context.storageState(),
  })
  const plain = await nojs.newPage()
  await plain.goto("/members")
  await expect(plain.locator("html")).toHaveClass(/\bui-dark\b/)
  // The menu opens with the browser's own popover commands. Playwright's
  // stability check stalls on the opening menu without JavaScript, so skip it.
  await plain.getByRole("button", { name: /^Kontomeny för/ }).click()
  const menuSwitch = plain
    .locator("#fh-account-menu")
    .getByRole("switch", { name: "Mörkt läge" })
  await expect(menuSwitch).toBeChecked()
  await menuSwitch.click({ force: true })
  await plain
    .locator("#fh-account-menu")
    .getByRole("button", { name: "Spara" })
    .click({ force: true })
  await expect(plain).toHaveURL(/\/members$/)
  await expect(plain.locator("html")).toHaveClass(/\bui-light\b/)
  await nojs.close()
  await context.close()
})

test("Portalen: the whole site switches style, and it sticks", async ({
  browser,
}) => {
  const context = await browser.newContext({
    locale: "sv-SE",
    colorScheme: "light",
  })
  const page = await context.newPage()
  await page.goto(adminLink("th_portal", "Petra Portal"))
  await page.getByRole("button", { name: "Logga in som Petra Portal" }).click()
  await expect(page).toHaveURL(/\/settings\/security/)

  const html = page.locator("html")
  await expect(html).not.toHaveClass(/fh-style-portal/)
  // The ticker and the member counter are there in both styles.
  await expect(page.getByRole("region", { name: "LAJV!" })).toBeVisible()
  await expect(page.getByText(/\d+ Fredaheadare/).first()).toBeAttached()

  await visit(page, "/settings/theme")
  // A tap switches and saves (the Byt stil button is for no JavaScript).
  await page.getByRole("radio", { name: /^Portalen/ }).check()
  await expect(
    toast(page, "Tjoho! Nu har du ny stil på hela sajten!"),
  ).toBeVisible()
  // Right away (no reload), then from the server on the next page load.
  await expect(html).toHaveClass(/fh-style-portal/)
  await page.reload()
  await expect(html).toHaveClass(/fh-style-portal/)
  // Fredde shows up by the logo, and headings go Verdana.
  await expect(page.locator(".fh-brand .fh-mascot")).toBeVisible()
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS(
    "font-family",
    /Verdana/,
  )

  // And back.
  await page.getByRole("radio", { name: /^Klistermärke/ }).check()
  await expect(html).not.toHaveClass(/fh-style-portal/)
  await context.close()
})
