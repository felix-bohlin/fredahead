import { test as base } from "@playwright/test"

/**
 * Playwright's `test`, plus one automatic fixture: the browser contexts a
 * test opens with `browser.newContext()` (every `loginAs`) are closed when
 * the test ends. Playwright only closes the contexts of its own `page` and
 * `context` fixtures, and all tests share one worker and one server, so a
 * context left open keeps its page polling the server for the rest of the
 * run, and a failing test's error context can show a stray page.
 */
export const test = base.extend<{ closeOpenedContexts: void }>({
  closeOpenedContexts: [
    async ({ browser }, use) => {
      const before = new Set(browser.contexts())
      await use()
      await Promise.all(
        browser
          .contexts()
          .filter((context) => !before.has(context))
          .map((context) => context.close()),
      )
    },
    { auto: true },
  ],
})
