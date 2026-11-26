import { type Browser, expect, type Page } from "@playwright/test"
import { test } from "./fixtures.ts"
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

async function png(page: Page, width: number, height: number, color: string) {
  const dataUrl = await page.evaluate(
    ({ width, height, color }) => {
      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext("2d")!
      context.fillStyle = color
      context.fillRect(0, 0, width, height)
      return canvas.toDataURL("image/png")
    },
    { width, height, color },
  )
  return Buffer.from(dataUrl.split(",")[1], "base64")
}

const feed = (page: Page) => page.getByRole("region", { name: "Flödet" })
const postWith = (page: Page, text: string) =>
  feed(page).locator('article[id^="s-"]').filter({ hasText: text })

test("text typed before the page hydrates stays in the composer", async ({
  browser,
}) => {
  const { context, page } = await loginAs(browser, "feed_early", "Elsa Tidig")
  // Hold the app's JavaScript back until the text is in, like a slow phone.
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route("**/_app/immutable/**", async (route) => {
    await held
    await route.continue()
  })
  // Module scripts hold back DOMContentLoaded, so wait for the field instead.
  await page.goto("/", { waitUntil: "commit" })
  const field = page.getByLabel("Vad händer, Elsa?")
  await field.fill("Skrivet innan sidan vaknat")
  await expect(page.locator("html[data-hydrated]")).toHaveCount(0)
  release()
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await expect(field).toHaveValue("Skrivet innan sidan vaknat")
  await page.getByRole("button", { name: "Posta" }).click()
  const post = postWith(page, "Skrivet innan sidan vaknat")
  await expect(post).toBeVisible()

  // A field's starting text is in the server's HTML too: the edit page
  // without JavaScript.
  const id = (await post.getAttribute("id"))!.slice("s-".length)
  const nojs = await browser.newContext({
    locale: "sv-SE",
    javaScriptEnabled: false,
    storageState: await context.storageState(),
  })
  const plain = await nojs.newPage()
  await plain.goto(`/s/${id}?edit`)
  await expect(plain.getByLabel("Redigera inlägget")).toHaveValue(
    "Skrivet innan sidan vaknat",
  )
})

test("write a post with photos, edit it, filter the feed and delete it", async ({
  browser,
}) => {
  const { context, page } = await loginAs(browser, "feed_writer", "Fia Flöde")
  await page.goto("/")
  await expect(
    page.getByRole("heading", { name: "Tjena Fia Flöde!" }),
  ).toBeVisible()

  // A text post with a link and a mention.
  await page
    .getByLabel("Vad händer, Fia?")
    .fill("Första inlägget! Hej @feed_writer")
  await page.getByRole("button", { name: "Posta" }).click()
  const first = postWith(page, "Första inlägget!")
  await expect(first).toBeVisible()
  await expect(
    first.getByRole("link", { name: "@feed_writer" }),
  ).toHaveAttribute("href", "/u/feed_writer")
  await expect(page.getByLabel("Vad händer, Fia?")).toHaveValue("")
  await expect(toast(page, "Tjoho, postat!")).toBeVisible()

  // A post with two photos (and no words).
  await page.getByRole("button", { name: "Foton", exact: true }).click()
  await expect(page.getByLabel(/Välj foton/)).toBeFocused()
  await page.getByLabel(/Välj foton/).setInputFiles([
    {
      name: "a.png",
      mimeType: "image/png",
      buffer: await png(page, 1200, 800, "#e4572e"),
    },
    {
      name: "b.png",
      mimeType: "image/png",
      buffer: await png(page, 800, 1200, "#29335c"),
    },
  ])
  const publish = page.getByRole("button", { name: "Posta" })
  await expect(publish).toBeEnabled()
  // OPUI's FileUpload rows: a finished one has no Progress and no error.
  const rows = page.locator(".ui-file-upload .ui-list > li")
  await expect(
    page.locator(
      ".ui-file-upload .ui-list > li:not(.ui-state-error):not(:has(progress))",
    ),
  ).toHaveCount(2)

  // The same photo again is skipped; more than fit are left out, out loud.
  const extra = await Promise.all(
    ["c", "d", "e", "f", "g"].map(async (name, i) => ({
      name: `${name}.png`,
      mimeType: "image/png",
      buffer: await png(page, 300 + i, 200, "#8fb339"),
    })),
  )
  await page.getByLabel(/Välj foton/).setInputFiles([
    {
      name: "a.png",
      mimeType: "image/png",
      buffer: await png(page, 1200, 800, "#e4572e"),
    },
    ...extra,
  ])
  await expect(
    toast(page, "Oj, högst 6 foton åt gången! 1 fick stanna utanför."),
  ).toBeVisible()
  await expect(rows).toHaveCount(6)
  // Removing works at any stage, uploading included.
  for (const name of ["c", "d", "e", "f"])
    await page.getByRole("button", { name: `Ta bort ${name}.png` }).click()
  await expect(rows).toHaveCount(2)
  await expect(publish).toBeEnabled()
  await publish.click()
  const photoPost = feed(page)
    .locator('article[id^="s-"]')
    .filter({ has: page.locator(".fh-post-photos") })
  await expect(photoPost.locator(".fh-post-photos img")).toHaveCount(2)
  // In the order they were listed (a is the wide one), not the order they finished.
  await expect(
    photoPost.locator(".fh-post-photos img").first(),
  ).toHaveAttribute("width", "1200")
  await expect(page.locator(".ui-file-upload")).toHaveCount(0)

  // A tap opens the photos full screen, at that photo; the link stays the
  // share link. Esc closes it, and so does a swipe down on a phone.
  const second = photoPost.locator(".fh-post-photos a").nth(1)
  await expect(second).toHaveAttribute("href", /^\/photos\/\d+$/)
  await second.click()
  const viewer = page.getByRole("dialog", { name: "Inläggets foton" })
  await expect(viewer).toBeVisible()
  await expect(viewer.locator(".ui-lightbox-count")).toHaveText("2 / 2")
  await expect(
    viewer.getByRole("img", { name: "Foto 2 av 2" }),
  ).toBeInViewport()
  await expect(page).toHaveURL("/")
  await page.keyboard.press("Escape")
  await expect(viewer).toHaveCount(0)
  await photoPost.locator(".fh-post-photos a").first().click()
  await expect(viewer.locator(".ui-lightbox-count")).toHaveText("1 / 2")
  const cdp = await page.context().newCDPSession(page)
  // A touch screen, so the touches below become pointer events.
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true })
  // A swipe down on the header (here on the counter) closes it: the
  // Drawer's own swipe. The photos only pan sideways. Measured once the
  // viewer is done sliding up and fills the screen.
  await expect.poll(async () => (await viewer.boundingBox())?.y).toBe(0)
  const grip = (await viewer.locator(".ui-lightbox-count").boundingBox())!
  const point = (dy: number) => ({
    touchPoints: [
      { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 + dy },
    ],
  })
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    ...point(0),
  })
  for (const dy of [20, 60, 120, 180, 240]) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      ...point(dy),
    })
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  })
  await expect(viewer).toHaveCount(0)

  // Tabs: posts only, events only.
  const tabs = page.locator(".fh-feed-tabs")
  await tabs.getByText("Händelser", { exact: true }).click()
  await expect(page).toHaveURL("/?tab=events")
  await expect(postWith(page, "Första inlägget!")).toHaveCount(0)
  await tabs.getByText("Inlägg", { exact: true }).click()
  await expect(page).toHaveURL("/?tab=posts")
  await expect(postWith(page, "Första inlägget!")).toBeVisible()

  // Edit right there in the feed: no trip to the post's page and back.
  const original = postWith(page, "Första inlägget!")
  await original.getByRole("button", { name: /Fler finesser/ }).click()
  await original.getByRole("link", { name: "Redigera" }).click()
  await expect(page).toHaveURL("/?tab=posts")
  // Cancelling (Escape) leaves it as it was.
  await page.getByLabel("Redigera inlägget").press("Escape")
  await expect(page.getByLabel("Redigera inlägget")).toHaveCount(0)
  await original.getByRole("button", { name: /Fler finesser/ }).click()
  await original.getByRole("link", { name: "Redigera" }).click()
  await page.getByLabel("Redigera inlägget").fill("Första inlägget, nu ändrat.")
  await page.getByRole("button", { name: "Spara" }).click()
  await expect(page).toHaveURL("/?tab=posts")
  await expect(page.getByLabel("Redigera inlägget")).toHaveCount(0)
  const edited = postWith(page, "Första inlägget, nu ändrat.")
  await expect(edited).toBeVisible()
  await expect(edited.getByText("redigerat")).toBeVisible()

  // Delete from the feed: saying no keeps it, saying yes removes it.
  await page.goto("/")
  page.once("dialog", (dialog) => dialog.dismiss())
  await postWith(page, "nu ändrat")
    .getByRole("button", { name: /Fler finesser/ })
    .click()
  await postWith(page, "nu ändrat")
    .getByRole("button", { name: "Ta bort" })
    .click()
  await expect(postWith(page, "nu ändrat")).toBeVisible()
  page.once("dialog", (dialog) => dialog.accept())
  await postWith(page, "nu ändrat")
    .getByRole("button", { name: /Fler finesser/ })
    .click()
  await postWith(page, "nu ändrat")
    .getByRole("button", { name: "Ta bort" })
    .click()
  await expect(postWith(page, "nu ändrat")).toHaveCount(0)
  await expect(
    toast(page, "Inlägget är borttaget. Som om det aldrig hänt!"),
  ).toBeVisible()
  await expect(page).toHaveURL("/")
  await context.close()
})

test("wall posts show up as events", async ({ browser }) => {
  adminLink("feed_wall_owner", "Vera Vägg")
  const { context, page } = await loginAs(browser, "feed_guest", "Gustav Gäst")
  await page.goto("/u/feed_wall_owner")
  await page
    .getByRole("textbox", { name: /Klottra på/ })
    .fill("Hej Vera, kul att ses!")
  await page.getByRole("button", { name: "Klottra!" }).click()
  await expect(
    page.locator('article[id^="s-"]').filter({ hasText: "kul att ses" }),
  ).toBeVisible()

  await page.goto("/?tab=events")
  const event = feed(page)
    .locator(".fh-event")
    .filter({ hasText: "Vera Väggs vägg" })
    .first()
  await expect(event).toContainText("Gustav Gäst klottrade på Vera Väggs vägg")
  await expect(
    event.getByRole("link", { name: "Hej Vera, kul att ses!" }),
  ).toHaveAttribute("href", /^\/s\/\d+$/)

  await context.close()
})

test("shared from another app: the words and photos land in the composer", async ({
  browser,
}) => {
  const { context, page } = await loginAs(browser, "feed_sharer", "Sam Delare")
  await page.goto("/")
  const image = await png(page, 40, 30, "#ff44aa")
  // What the service worker keeps from a share (keepShare in service-worker.ts).
  await page.evaluate(
    async (bytes) => {
      const cache = await caches.open("fh-share")
      await cache.put(
        "/share/0",
        new Response(new Uint8Array(bytes), {
          headers: { "content-type": "image/png", "x-name": "delad.png" },
        }),
      )
    },
    [...image],
  )

  await page.goto("/?share=photos&text=Kolla%20h%C3%A4r!#fh-compose")
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await expect(page.getByLabel("Vad händer, Sam?")).toHaveValue("Kolla här!")
  await expect(page.getByText("delad.png")).toBeVisible()
  // Taken once: the address loses the share.
  await expect(page).toHaveURL(/\/#fh-compose$/)
  // Still there once the share is taken.
  await expect(page.getByLabel("Vad händer, Sam?")).toHaveValue("Kolla här!")
  await page.getByRole("button", { name: "Posta" }).click()
  await expect(postWith(page, "Kolla här!").locator("img")).toHaveCount(1)

  await context.close()
})

test("older posts load in place", async ({ browser }) => {
  const { context, page } = await loginAs(browser, "feed_pager", "Pelle Pager")
  await page.goto("/")
  const composer = page.getByLabel("Vad händer, Pelle?")
  for (let i = 0; i < 17; i++) {
    await composer.fill(`Sida-test ${i}`)
    await page.getByRole("button", { name: "Posta" }).click()
    await expect(postWith(page, `Sida-test ${i}`)).toBeVisible()
  }
  // The first page has 16 items; the oldest of these posts is on the next.
  await expect(postWith(page, "Sida-test 0")).toHaveCount(0)
  // 17 "Tjoho, postat!" toasts stack over the bottom of the page for a while.
  await expect(page.locator("opui-toaster li")).toHaveCount(0, {
    timeout: 15_000,
  })
  await page.getByRole("link", { name: "Visa äldre" }).click()
  await expect(postWith(page, "Sida-test 0")).toBeVisible()
  await expect(postWith(page, "Sida-test 16")).toBeVisible()
  // What was loaded is in the URL: a refresh (or a reaction's reload) keeps it.
  await expect(page).toHaveURL("/?pages=2")
  // Other tests' posts may be older still: keep going to the end, where the
  // end of the feed takes focus and says so.
  const older = page.getByRole("link", { name: "Visa äldre" })
  for (let pages = 3; pages <= 10 && (await older.count()); pages++) {
    await older.click()
    await expect(page).toHaveURL(`/?pages=${pages}`)
  }
  await expect(page.getByText("Det var allt!")).toBeFocused()
  await page.reload()
  await expect(postWith(page, "Sida-test 0")).toBeVisible()

  // Without JavaScript: plain pages, older and back up.
  const nojs = await browser.newContext({
    locale: "sv-SE",
    javaScriptEnabled: false,
    storageState: await context.storageState(),
  })
  const plain = await nojs.newPage()
  await plain.goto("/")
  await plain.getByRole("link", { name: "Visa äldre" }).click()
  await expect(plain).toHaveURL(/\/\?before=\d+$/)
  await expect(postWith(plain, "Sida-test 0")).toBeVisible()
  await expect(postWith(plain, "Sida-test 16")).toHaveCount(0)
  await plain.getByRole("link", { name: "Visa nyare" }).click()
  await expect(postWith(plain, "Sida-test 16")).toBeVisible()
  await nojs.close()

  await context.close()
})
