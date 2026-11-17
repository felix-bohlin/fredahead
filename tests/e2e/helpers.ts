import { execFileSync } from "node:child_process"
import type { BrowserContext, Page } from "@playwright/test"

const PERSIST = ".wrangler/e2e"
const BASE = "http://localhost:8787"

function run(script: string, args: string[]): string {
  return execFileSync(
    "node",
    [script, ...args, "--persist-to", PERSIST, "--base", BASE],
    {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    },
  )
}

/**
 * A one-time admin login link; creates the account (as admin) if needed.
 * With a passphrase, like the workflow's links, opening it asks for it.
 */
export function adminLink(
  username: string,
  name = username,
  options: { passphrase?: string } = {},
): string {
  const out = run("scripts/admin-link.ts", [
    "--target",
    "local",
    "--username",
    username,
    "--name",
    name,
    ...(options.passphrase ? ["--passphrase", options.passphrase] : []),
  ])
  const link = out.match(/http:\/\/\S+\/l\/[\w-]+/)?.[0]
  if (!link) throw new Error(`no link in: ${out}`)
  return link
}

export function inviteFrom(username: string): string {
  return run("scripts/dev-invite.ts", ["--from", username]).trim()
}

/**
 * A Chromium virtual authenticator for this page: platform-style, with
 * resident keys and user verification, answering prompts automatically.
 */
export async function virtualAuthenticator(
  context: BrowserContext,
  page: Page,
) {
  const cdp = await context.newCDPSession(page)
  await cdp.send("WebAuthn.enable")
  const { authenticatorId } = await cdp.send(
    "WebAuthn.addVirtualAuthenticator",
    {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    },
  )
  return {
    async credentialCount() {
      const { credentials } = await cdp.send("WebAuthn.getCredentials", {
        authenticatorId,
      })
      return credentials.length
    },
  }
}

/** Log out through the account menu (an OPUI Menu popover on the avatar). */
export async function logOut(page: Page) {
  await page.getByRole("button", { name: /^Kontomeny för/ }).click()
  await page.getByRole("button", { name: "Logga ut" }).click()
}

/** A confirmation toast (OPUI Toaster) with this text. */
export function toast(page: Page, text: string | RegExp) {
  return page.locator("opui-toaster li").filter({ hasText: text })
}

/** Go somewhere and wait until the page is hydrated (enhanced forms work). */
export async function visit(page: Page, path: string) {
  await page.goto(path)
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
}
