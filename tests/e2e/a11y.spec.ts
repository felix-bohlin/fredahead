import AxeBuilder from "@axe-core/playwright"
import { expect, type Page } from "@playwright/test"
import { test } from "./fixtures.ts"
// OPUI's own field check (`npx opui-css check`), not in the package's exports yet.
import { checkHtml } from "../../node_modules/opui-css/bin/check.mjs"
import { adminLink, visit } from "./helpers.ts"

/** Serious and critical axe violations on the page, as readable lines. */
async function violations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze()
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)
}

/**
 * Fields whose label, part ids or `aria-describedby` don't follow the
 * control's `id`, by OPUI's rules: axe passes a control that has lost its
 * hint or error, so this catches what the Field move made easy to miss.
 */
async function fieldProblems(page: Page) {
  return checkHtml(await page.content()).problems.map(
    (problem) => `opui-css check: ${problem.message}`,
  )
}

test("a skip link leads past the header to the page", async ({ page }) => {
  await page.goto(adminLink("a11y_skip", "Sixten Skip"))
  await page.getByRole("button", { name: "Logga in som Sixten Skip" }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  await visit(page, "/members")
  await page.keyboard.press("Tab")
  const skip = page.getByRole("link", { name: "Hoppa till innehållet" })
  await expect(skip).toBeFocused()
  await expect(skip).toBeInViewport()
  await page.keyboard.press("Enter")
  await expect(page.locator("#fh-content")).toBeFocused()
})

test("the login page has no serious accessibility problems", async ({
  page,
}) => {
  await page.goto("/login")
  expect(await violations(page)).toEqual([])
})

for (const scheme of ["light", "dark"] as const) {
  test(`key member pages have no serious accessibility problems (${scheme})`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      locale: "sv-SE",
      colorScheme: scheme,
    })
    const page = await context.newPage()
    await page.goto(adminLink(`a11y_${scheme}`, "Ally Axe"))
    await page.getByRole("button", { name: "Logga in som Ally Axe" }).click()
    await expect(page).toHaveURL(/\/settings\/security/)
    await visit(page, "/")
    // Each run its own words: both runs share the feed (and a retry posts again).
    const words = `Tillgänglighet (${scheme}, ${Date.now()})!`
    await page.getByLabel("Vad händer, Ally?").fill(words)
    await page.getByRole("button", { name: "Posta" }).click()
    await expect(
      page.locator('article[id^="s-"]').filter({ hasText: words }),
    ).toBeVisible()

    const found: Record<string, string[]> = {}
    for (const path of [
      "/",
      `/u/a11y_${scheme}`,
      "/members",
      "/leaderboard",
      "/invites",
      "/notifications",
      "/messages",
      "/groups/new",
      "/shouts",
      "/settings/profile",
      "/settings/theme",
      "/settings/account",
      "/settings/notifications",
      "/admin/bp",
      "/settings/security",
    ]) {
      await page.goto(path)
      const problems = [
        ...(await violations(page)),
        ...(await fieldProblems(page)),
      ]
      if (problems.length) found[path] = problems
    }
    // A field showing its error, after a failed submit.
    await page.goto("/settings/account")
    await page.locator('input[name="confirm"]').fill("fel")
    await page.locator('form[action="?/delete"] button[type="submit"]').click()
    await expect(
      page.locator('input[name="confirm"][aria-invalid="true"]'),
    ).toBeVisible()
    const errorProblems = await fieldProblems(page)
    if (errorProblems.length) found["a field with an error"] = errorProblems
    // The shoutbox drawer with the @mention suggestions open.
    await page.goto("/members")
    await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
    await page.getByRole("link", { name: /Megafonen/ }).click()
    const field = page
      .getByRole("dialog", { name: /Megafonen/ })
      .getByRole("textbox", { name: "Skriv i Megafonen" })
    await field.click()
    await field.pressSequentially("Hej @a11y")
    await expect(page.getByRole("listbox")).toBeVisible()
    // Measure once the drawer has slid in (mid-fade colors aren't real).
    await page.waitForFunction(() =>
      document.getAnimations().every((a) => a.playState !== "running"),
    )
    const drawerProblems = await violations(page)
    if (drawerProblems.length) found["shoutbox drawer"] = drawerProblems

    expect(found).toEqual({})
    await context.close()
  })
}
