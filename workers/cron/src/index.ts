/**
 * Nightly: sweep leftovers (never-posted composer photos, expired sessions,
 * old device links, R2 trash) and announce level-ups, ended polls and
 * today's birthdays. Mondays: a full logical backup of D1 to R2.
 * The logic lives in the app (src/lib/server/services/maintenance.ts) and is
 * covered by its integration tests.
 */
import { getDb } from "../../../src/lib/server/db/client.ts"
import { backup, sweep } from "../../../src/lib/server/services/maintenance.ts"
import { announceLevelUps } from "../../../src/lib/server/services/points.ts"
import { announceBirthdays } from "../../../src/lib/server/services/celebrations.ts"
import { announcePollEnds } from "../../../src/lib/server/services/polls.ts"

interface Env {
  DB: D1Database
  MEDIA: R2Bucket
  BACKUPS: R2Bucket
}

export default {
  async scheduled(controller, env) {
    const now = controller.scheduledTime
    const swept = await sweep(getDb(env.DB), env.MEDIA, now)
    console.log("sweep", JSON.stringify(swept))
    // Level-ups for people who passed a level without visiting since.
    const levelled = await announceLevelUps(getDb(env.DB), now)
    console.log("level-ups", levelled.length)
    console.log("polls ended", await announcePollEnds(getDb(env.DB), now))
    // 03:17 UTC: early morning in Stockholm, so the day starts with them.
    console.log("birthdays", await announceBirthdays(getDb(env.DB), now))
    if (new Date(now).getUTCDay() === 1) {
      const saved = await backup(env.DB, env.BACKUPS, now)
      console.log("backup", JSON.stringify(saved))
    }
  },
} satisfies ExportedHandler<Env>
