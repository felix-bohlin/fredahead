import { type Browser, expect } from "@playwright/test"
import { test } from "./fixtures.ts"
import { adminLink, visit } from "./helpers.ts"

async function loginAs(browser: Browser, username: string, name: string) {
  const context = await browser.newContext({ locale: "sv-SE" })
  const page = await context.newPage()
  await page.goto(adminLink(username, name))
  await page.getByRole("button", { name: `Logga in som ${name}` }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  return { context, page }
}

test("notifications: the settings page, the server key, and what a push says", async ({
  browser,
}) => {
  const ann = await loginAs(browser, "push_ann", "Ann Avisering")
  const ben = await loginAs(browser, "push_ben", "Ben Avisering")

  // The page says what this browser can do (headless Chromium has no push service to reach).
  await visit(ann.page, "/settings/notifications")
  await expect(
    ann.page.getByRole("heading", { name: "Aviseringar 🔔", level: 1 }),
  ).toBeVisible()
  await expect(ann.page.getByRole("main").getByRole("status")).not.toHaveText(
    "Laddar…",
  )

  // The server's VAPID public key: a raw P-256 point, the same every time.
  const key = (await (await ann.page.request.get("/api/push")).json()) as {
    publicKey: string
  }
  expect(Buffer.from(key.publicKey, "base64url")).toHaveLength(65)
  expect(
    (
      (await (await ann.page.request.get("/api/push")).json()) as {
        publicKey: string
      }
    ).publicKey,
  ).toBe(key.publicKey)
  // Only https push endpoints are taken.
  expect(
    (
      await ann.page.request.post("/api/push", {
        data: { endpoint: "http://insecure.example/x" },
      })
    ).status(),
  ).toBe(400)

  // What a push says: how much is new, never what.
  const summary = async () =>
    (await (await ann.page.request.get("/api/push/summary")).json()) as {
      title: string
      body: string
      url: string
    }
  expect((await summary()).body).toBe("Inget nytt just nu, men kika gärna in!")
  await visit(ben.page, "/messages/push_ann")
  await ben.page
    .getByRole("textbox", { name: "Skriv till Ann Avisering" })
    .fill("Hemligt innehåll")
  await ben.page.getByRole("button", { name: "Skicka" }).click()
  await expect(
    ben.page.getByText("Hemligt innehåll", { exact: true }),
  ).toBeVisible()
  const after = await summary()
  expect(after).toMatchObject({
    title: "Fredahead",
    body: "1 oläst konversation väntar",
    url: "/messages",
  })
  expect(JSON.stringify(after)).not.toContain("Hemligt")

  // Logged out, a device gets no summary (the service worker then unsubscribes).
  const anon = await browser.newContext()
  expect(
    (await anon.request.get("http://localhost:8787/api/push/summary")).status(),
  ).toBe(401)
  await anon.close()
  await ann.context.close()
  await ben.context.close()
})
