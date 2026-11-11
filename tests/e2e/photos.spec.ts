import AxeBuilder from "@axe-core/playwright"
import { type Browser, expect, type Page, test } from "@playwright/test"
import { adminLink, toast } from "./helpers.ts"

test.describe.configure({ mode: "serial" })

async function loginAs(browser: Browser, username: string, name: string) {
  const context = await browser.newContext({ locale: "sv-SE" })
  const page = await context.newPage()
  await page.goto(adminLink(username, name))
  await page.getByRole("button", { name: `Logga in som ${name}` }).click()
  await expect(page).toHaveURL(/\/settings\/security/)
  return { context, page }
}

/** A real PNG drawn by the browser, so the resize pipeline gets a real image. */
async function png(page: Page, width: number, height: number, color: string) {
  const dataUrl = await page.evaluate(
    ({ width, height, color }) => {
      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext("2d")!
      context.fillStyle = color
      context.fillRect(0, 0, width, height)
      context.fillStyle = "#fff"
      context.fillRect(width / 4, height / 4, width / 2, height / 2)
      return canvas.toDataURL("image/png")
    },
    { width, height, color },
  )
  return Buffer.from(dataUrl.split(",")[1], "base64")
}

/** Serious and critical axe violations on the page. */
async function violations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze()
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)
}

test("albums: create a shared album, upload resized photos, caption, delete", async ({
  browser,
}) => {
  const { context, page } = await loginAs(browser, "photo_admin", "Pia Foto")
  await page.getByRole("link", { name: "Foton" }).first().click()
  await expect(page).toHaveURL("/albums")

  await page.getByLabel("Vad ska albumet heta?").fill("Kalaset 2026")
  await page.getByLabel(/Gemensamt album/).check()
  await page.getByRole("button", { name: "Skapa album" }).click()
  await expect(
    page.getByRole("heading", { name: "Kalaset 2026" }),
  ).toBeVisible()
  const albumUrl = page.url()

  // A big landscape photo and a small portrait one.
  const files = [
    {
      name: "stor.png",
      mimeType: "image/png",
      buffer: await png(page, 3000, 2000, "#e4572e"),
    },
    {
      name: "liten.png",
      mimeType: "image/png",
      buffer: await png(page, 300, 400, "#29335c"),
    },
  ]
  await page.getByLabel(/Välj foton/).setInputFiles(files)
  const grid = page.getByRole("list", { name: "Kalaset 2026" })
  await expect(grid.getByRole("listitem")).toHaveCount(2)
  await expect(page.locator("main hgroup")).toContainText("2 foton")
  // The album and photo pages pass axe too (the grid's links have names).
  expect(await violations(page)).toEqual([])
  await grid.getByRole("link").first().click()
  await expect(page.getByRole("heading", { level: 1 })).toBeAttached()
  expect(await violations(page)).toEqual([])
  await page.goBack()

  // Thumbnails come from R2 through /media: resized, members-only, cached for good.
  const thumbs = grid.locator("img")
  const src = await thumbs.first().getAttribute("src")
  expect(src).toMatch(/^\/media\/p\/[\w-]+\/t$/)
  const thumb = await page.request.get(src!)
  expect(thumb.status()).toBe(200)
  expect(thumb.headers()["content-type"]).toBe("image/webp")
  expect(thumb.headers()["cache-control"]).toContain("immutable")
  const anonymous = await browser.newContext()
  expect(
    (await anonymous.request.get(`http://localhost:8787${src}`)).status(),
  ).toBe(401)
  await anonymous.close()

  // Full images: the big photo was scaled down to 2048 px, the small one kept.
  // (The two upload in parallel, so either can be the newer one.)
  const full = page.locator("figure img")
  // Svelte reuses the <img> between photos, so wait for the new src to load.
  let lastSrc: string | null = null
  const naturalWidth = async () => {
    await expect(full).not.toHaveAttribute("src", lastSrc ?? "")
    lastSrc = await full.getAttribute("src")
    let width = 0
    await expect
      .poll(async () => {
        width = await full.evaluate((img: HTMLImageElement) =>
          img.complete ? img.naturalWidth : 0,
        )
        return width
      })
      .toBeGreaterThan(0)
    return width
  }
  await page.locator('a[href^="/photos/"]').last().click()
  const older = await naturalWidth()
  await page.getByRole("link", { name: "Nyare" }).click()
  const newer = await naturalWidth()
  expect([older, newer].sort((a, b) => a - b)).toEqual([300, 2048])
  await expect(page.getByRole("link", { name: "Äldre" })).toBeVisible()

  await page.getByLabel("Bildtext").fill("Tårtan! 🎂")
  await page.getByRole("button", { name: "Spara bildtext" }).click()
  await expect(page.locator("figcaption")).toHaveText("Tårtan! 🎂")

  page.once("dialog", (dialog) => dialog.accept())
  await page.getByRole("button", { name: "Ta bort fotot" }).click()
  await expect(page).toHaveURL(albumUrl)
  await expect(grid.getByRole("listitem")).toHaveCount(1)
  await context.close()
})

test("personal albums take photos only from their owner; avatars show everywhere", async ({
  browser,
}) => {
  const owner = await loginAs(browser, "album_owner", "Olle Ägare")
  await owner.page.goto("/albums")
  await owner.page.getByLabel("Vad ska albumet heta?").fill("Ollesemester")
  // Not an admin choice here: personal album.
  await owner.page.getByRole("button", { name: "Skapa album" }).click()
  await expect(
    owner.page.getByRole("heading", { name: "Ollesemester" }),
  ).toBeVisible()
  const albumUrl = owner.page.url()
  await expect(owner.page.getByLabel(/Välj foton/)).toHaveCount(1)

  const other = await loginAs(browser, "album_guest", "Gun Gäst")
  await other.page.goto(albumUrl)
  await expect(
    other.page.getByRole("heading", { name: "Ollesemester" }),
  ).toBeVisible()
  await expect(other.page.getByLabel(/Välj foton/)).toHaveCount(0)

  // The album is listed on the owner's profile.
  await other.page.goto("/u/album_owner")
  await expect(
    other.page.getByRole("link", { name: "Ollesemester" }),
  ).toBeVisible()
  await other.context.close()

  // Profile picture: cropped square, shown in the header and on the profile.
  await owner.page.goto("/settings/profile")
  await owner.page.getByLabel(/Välj en bild/).setInputFiles({
    name: "jag.png",
    mimeType: "image/png",
    buffer: await png(owner.page, 900, 600, "#3a7d44"),
  })
  await expect(
    toast(owner.page, "Profilbilden är sparad! Snyggt! 📸"),
  ).toBeVisible()
  const headerAvatar = owner.page
    .getByRole("button", { name: /^Kontomeny för/ })
    .locator("img")
  await expect(headerAvatar).toHaveAttribute("src", /^\/media\/a\/[\w-]+\/t$/)
  await owner.page.goto("/u/album_owner")
  const big = owner.page.getByRole("main").locator(".ui-avatar img").first()
  await expect(big).toHaveJSProperty("complete", true)
  expect(
    await big.evaluate((img: HTMLImageElement) => [
      img.naturalWidth,
      img.naturalHeight,
    ]),
  ).toEqual([512, 512])

  await owner.page.goto("/settings/profile")
  await owner.page.getByRole("button", { name: "Ta bort profilbilden" }).click()
  await expect(
    owner.page.getByRole("button", { name: "Ta bort profilbilden" }),
  ).toHaveCount(0)
  await owner.context.close()
})
