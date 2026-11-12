/**
 * Integration harness: a real D1 (Miniflare, in memory) with every migration
 * in drizzle/ applied, in journal order, split on drizzle's breakpoints.
 */
import { readFileSync } from "node:fs"
import { getPlatformProxy } from "wrangler"
import { getDb } from "../../src/lib/server/db/client.ts"

const root = new URL("../../", import.meta.url)

function migrationStatements(): string[] {
  const journal = JSON.parse(
    readFileSync(new URL("drizzle/meta/_journal.json", root), "utf8"),
  ) as { entries: { tag: string }[] }
  return journal.entries.flatMap(({ tag }) =>
    readFileSync(new URL(`drizzle/${tag}.sql`, root), "utf8")
      .split("--> statement-breakpoint")
      .map((chunk) => chunk.trim())
      // Drop chunks that are only comments.
      .filter((chunk) =>
        chunk
          .split("\n")
          .some((line) => line.trim() && !line.trim().startsWith("--")),
      ),
  )
}

export async function freshDb() {
  const proxy = await getPlatformProxy<Cloudflare.Env>({
    environment: "dev",
    persist: false,
  })
  const d1 = proxy.env.DB
  for (const statement of migrationStatements()) {
    await d1.prepare(statement).run()
  }
  return {
    d1,
    db: getDb(d1),
    media: proxy.env.MEDIA,
    mediaOld: proxy.env.MEDIA_OLD!,
    dispose: () => proxy.dispose(),
  }
}
