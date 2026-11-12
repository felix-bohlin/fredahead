/**
 * Nightly: sweep leftovers (never-posted composer photos, expired sessions,
 * old device links, R2 trash, R2 objects nothing points at) and announce
 * level-ups, ended polls and today's birthdays. (Backups: .github/workflows/backup.yml exports D1 as
 * SQL each week, so no Worker CPU goes into them.)
 * The logic lives in the app (src/lib/server/services/maintenance.ts) and is
 * covered by its integration tests.
 */
import { getDb } from "../../../src/lib/server/db/client.ts"
import {
  moveMedia,
  reconcileMedia,
  sweep,
} from "../../../src/lib/server/services/maintenance.ts"
import { announceLevelUps } from "../../../src/lib/server/services/points.ts"
import { announceBirthdays } from "../../../src/lib/server/services/celebrations.ts"
import { announcePollEnds } from "../../../src/lib/server/services/polls.ts"

interface Env {
  DB: D1Database
  MEDIA: R2Bucket
  /** The old (North American) media bucket while its objects move to MEDIA. */
  MEDIA_OLD?: R2Bucket
}

export default {
  async scheduled(controller, env) {
    const now = controller.scheduledTime
    // Before the sweep: copy a page of the old bucket into the new one.
    if (env.MEDIA_OLD)
      console.log(
        "media move",
        JSON.stringify(
          await moveMedia(getDb(env.DB), env.MEDIA_OLD, env.MEDIA),
        ),
      )
    const swept = await sweep(getDb(env.DB), env.MEDIA, now)
    console.log("sweep", JSON.stringify(swept))
    // R2 objects no row points at (one page of the bucket a night).
    const reconciled = await reconcileMedia(getDb(env.DB), env.MEDIA, now)
    console.log("media reconcile", JSON.stringify(reconciled))
    // Level-ups for people who passed a level without visiting since.
    const levelled = await announceLevelUps(getDb(env.DB), now)
    console.log("level-ups", levelled.length)
    console.log("polls ended", await announcePollEnds(getDb(env.DB), now))
    // 03:17 UTC: early morning in Stockholm, so the day starts with them.
    console.log("birthdays", await announceBirthdays(getDb(env.DB), now))
  },
} satisfies ExportedHandler<Env>
