import { sqliteTable, text } from "drizzle-orm/sqlite-core"

/**
 * Runtime settings that change without a deploy (e.g. the pulse minimum interval).
 * The full schema lands in the next migration; this table proves the
 * Drizzle → D1 migration pipeline end to end.
 */
export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).notNull(),
})
