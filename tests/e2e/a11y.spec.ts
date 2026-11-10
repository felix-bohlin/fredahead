import AxeBuilder from "@axe-core/playwright"
import { expect, type Page, test } from "@playwright/test"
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
    await page.getByRole("button", { name: "Publicera" }).click()
    await expect(
      page.locator('article[id^="s-"]').filter({ hasText: words }),
    ).toBeVisible()

    const found: Record<string, string[]> = {}
    for (const path of [
      "/",
      `/u/a11y_${scheme}`,
      "/members",
      "/leaderboard",
      "/albums",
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
      const problems = await violations(page)
      if (problems.length) found[path] = problems
    }
    // The shoutbox drawer with the @mention suggestions open.
    await page.goto("/members")
    await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
    await page.getByRole("link", { name: /Shoutbox/ }).click()
    const field = page
      .getByRole("dialog", { name: /Shoutbox/ })
      .getByRole("textbox", { name: "Skriv i shoutboxen" })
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
