import AxeBuilder from "@axe-core/playwright"
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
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

test("post photos: resized uploads, /media, the photo page, caption, delete", async ({
  browser,
}) => {
  const { context, page } = await loginAs(browser, "photo_admin", "Pia Foto")
  await page.goto("/")

  // A big landscape photo and a small portrait one, in a post with no words.
  await page.getByRole("button", { name: "Foton", exact: true }).click()
  await page.getByLabel(/Välj foton/).setInputFiles([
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
  ])
  await expect(
    page.locator(".ui-file-upload-item[data-state=done]"),
  ).toHaveCount(2)
  await page.getByRole("button", { name: "Posta" }).click()
  const post = page
    .locator('article[id^="s-"]')
    .filter({ has: page.locator(".fh-post-photos") })
    .filter({ hasText: "Pia Foto" })
    .first()
  const links = post.locator('a[href^="/photos/"]')
  await expect(links).toHaveCount(2)
  const postId = (await post.getAttribute("id"))!.slice(2)

  // Thumbnails come from R2 through /media: resized, members-only, cached for good.
  const src = await post
    .locator(".fh-post-photos img")
    .first()
    .getAttribute("src")
  expect(src).toMatch(/^\/media\/p\/[\w-]+\/t$/)
  const thumb = await page.request.get(src!)
  expect(thumb.status()).toBe(200)
  expect(thumb.headers()["content-type"]).toBe("image/webp")
  expect(thumb.headers()["cache-control"]).toContain("immutable")
  // Again, now from Cloudflare's cache: the same bytes, still private for
  // the browser, and a 304 when the browser already has them.
  const again = await page.request.get(src!)
  expect(again.headers()["cache-control"]).toMatch(/^private/)
  expect(Buffer.compare(await again.body(), await thumb.body())).toBe(0)
  const revalidated = await page.request.get(src!, {
    headers: { "if-none-match": thumb.headers()["etag"] },
  })
  expect(revalidated.status()).toBe(304)
  // Members only, even once it's in the cache.
  const anonymous = await browser.newContext()
  expect(
    (await anonymous.request.get(`http://localhost:8787${src}`)).status(),
  ).toBe(401)
  await anonymous.close()

  // Full images: the big photo was scaled down to 2048 px, the small one kept.
  const photoUrls = await links.evaluateAll((as) =>
    as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!),
  )
  const widths: number[] = []
  for (const url of photoUrls) {
    await page.goto(url)
    const full = page.locator("figure img")
    let width = 0
    await expect
      .poll(async () => {
        width = await full.evaluate((img: HTMLImageElement) =>
          img.complete ? img.naturalWidth : 0,
        )
        return width
      })
      .toBeGreaterThan(0)
    widths.push(width)
  }
  expect(widths.sort((a, b) => a - b)).toEqual([300, 2048])

  // The photo page passes axe and leads back to its post.
  await expect(page.getByRole("heading", { level: 1 })).toBeAttached()
  expect(await violations(page)).toEqual([])
  await expect(
    page.getByRole("link", { name: "← Tillbaka till inlägget" }),
  ).toHaveAttribute("href", `/s/${postId}`)

  await page.getByLabel("Bildtext").fill("Tårtan! 🎂")
  await page.getByRole("button", { name: "Spara bildtext" }).click()
  await expect(page.locator("figcaption")).toHaveText("Tårtan! 🎂")

  page.once("dialog", (dialog) => dialog.accept())
  await page.getByRole("button", { name: "Ta bort fotot" }).click()
  await expect(page).toHaveURL(`/s/${postId}`)
  await expect(page.locator(".fh-post-photos img")).toHaveCount(1)
  await context.close()
})

test("avatars show everywhere", async ({ browser }) => {
  const owner = await loginAs(browser, "avatar_owner", "Olle Ägare")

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
  await owner.page.goto("/u/avatar_owner")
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

test("media still in the old bucket is served, and copied over", async ({
  browser,
}) => {
  // The move to the European bucket (runbook): MEDIA_OLD is a local bucket
  // here. Put an object only there, then read it through /media.
  const { context, page } = await loginAs(browser, "old_media", "Gammal Bild")
  const key = "a/oldbucketavatar00001/t"
  const dir = mkdtempSync(join(tmpdir(), "fh-old-"))
  const r2 = (args: string[]) =>
    execFileSync(
      "pnpm",
      [
        "exec",
        "wrangler",
        "r2",
        "object",
        ...args,
        "--local",
        "--env",
        "dev",
      ].concat(["--persist-to", ".wrangler/e2e"]),
      { stdio: "pipe" },
    )
  writeFileSync(join(dir, "in"), "old-bucket-bytes")
  r2([
    "put",
    `fredahead-media-old/${key}`,
    "--file",
    join(dir, "in"),
    "--content-type",
    "image/webp",
  ])

  const res = await page.request.get(`/media/${key}`)
  expect(res.status()).toBe(200)
  expect(await res.text()).toBe("old-bucket-bytes")
  expect(res.headers()["content-type"]).toBe("image/webp")
  await expect
    .poll(() => {
      try {
        r2(["get", `fredahead-media/${key}`, "--file", join(dir, "out")])
        return readFileSync(join(dir, "out"), "utf8")
      } catch {
        return null
      }
    })
    .toBe("old-bucket-bytes")
  await context.close()
})
