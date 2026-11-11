import { expect, test } from "@playwright/test"
import { adminLink, visit } from "./helpers.ts"

test("resting the mouse on a name pops up a profile card", async ({ page }) => {
  await visit(page, adminLink("hc_admin", "Hedda Hover"))
  await page.getByRole("button", { name: "Logga in som Hedda Hover" }).click()
  await expect(page).toHaveURL(/\/settings\/security/)

  await visit(page, "/members")
  const card = page.locator(".fh-hovercard")
  await expect(card).toBeHidden()

  await page
    .getByRole("link", { name: /Hedda Hover/ })
    .first()
    .hover()
  await expect(card).toBeVisible()
  await expect(card).toContainText("@hc_admin")
  await expect(card).toContainText("Det är ju du!")
  await expect(card).toContainText("Nivå 1")
  await expect(card.locator('a[href="/u/hc_admin"]').first()).toBeVisible()

  // Away from the link (and not onto the card), it closes after a moment.
  await page.mouse.move(0, 0)
  await expect(card).toBeHidden()

  // Someone who isn't here: no card data.
  const response = await page.request.get("/api/members/nobody_here")
  expect(response.status()).toBe(404)
})
