/**
 * Points and levels, derived from the activity counters in user_stats with
 * the weights and thresholds in config/points.ts. Nothing is stored per
 * action, so changing the config re-scores everyone's past activity at once.
 */

/** The counters points can be given for (columns of user_stats). */
export const STAT_KEYS = [
  "posts",
  "polls",
  "wallPostsWritten",
  "wallPostsReceived",
  "commentsWritten",
  "commentsReceived",
  "reactionsGiven",
  "reactionsReceived",
  "photos",
  "friends",
  "uniqueVisitors",
  "votes",
  "shouts",
  "pmsSent",
] as const

export type StatKey = (typeof STAT_KEYS)[number]
export type Stats = Record<StatKey, number>

export interface Level {
  /** Points needed to reach it. The first level needs 0. */
  min: number
  sv: string
  en: string
}

export interface PointsConfig {
  /** Points per counted thing, e.g. 10 per post. */
  points: Record<StatKey, number>
  /** Lowest first. */
  levels: Level[]
}

/** What's wrong with a config, for the test that guards the real one. */
export function configProblems(config: PointsConfig): string[] {
  const problems: string[] = []
  for (const key of STAT_KEYS) {
    const value = config.points[key]
    if (!Number.isInteger(value) || value < 0)
      problems.push(`points.${key} must be a whole number ≥ 0`)
  }
  if (!config.levels.length) problems.push("needs at least one level")
  else if (config.levels[0].min !== 0)
    problems.push("the first level must start at 0")
  config.levels.forEach((level, i) => {
    if (!level.sv.trim() || !level.en.trim())
      problems.push(`level ${i + 1} needs a Swedish and an English title`)
    if (!Number.isInteger(level.min))
      problems.push(`level ${i + 1}: min must be a whole number`)
    if (i > 0 && level.min <= config.levels[i - 1].min)
      problems.push(`level ${i + 1} must need more points than level ${i}`)
  })
  return problems
}

export function pointsFor(stats: Stats, config: PointsConfig): number {
  let total = 0
  for (const key of STAT_KEYS) total += (stats[key] ?? 0) * config.points[key]
  return total
}

export interface LevelInfo {
  /** 1-based, as shown ("level 3"). */
  number: number
  level: Level
  next: Level | null
  /** 0..1 of the way from this level to the next (1 at the top level). */
  progress: number
}

export function levelFor(points: number, config: PointsConfig): LevelInfo {
  let index = 0
  while (
    index + 1 < config.levels.length &&
    points >= config.levels[index + 1].min
  )
    index += 1
  const level = config.levels[index]
  const next = config.levels[index + 1] ?? null
  return {
    number: index + 1,
    level,
    next,
    progress: next ? (points - level.min) / (next.min - level.min) : 1,
  }
}

/**
 * The same sums as SQL fragments over user_stats columns, so the leaderboard
 * can sort and the level check can run in the database. Weights and
 * thresholds come from our own config (integers, validated), never from users.
 */
export function pointsSql(config: PointsConfig, alias = "user_stats"): string {
  const terms = STAT_KEYS.filter((key) => config.points[key] > 0).map(
    (key) => `${alias}.${snake(key)} * ${config.points[key]}`,
  )
  return terms.length ? `(${terms.join(" + ")})` : "0"
}

export function levelSql(config: PointsConfig, alias = "user_stats"): string {
  const points = pointsSql(config, alias)
  const cases = config.levels
    .map((level, i) => ({ min: level.min, number: i + 1 }))
    .slice(1)
    .reverse()
    .map(({ min, number }) => `WHEN ${points} >= ${min} THEN ${number}`)
  return cases.length ? `(CASE ${cases.join(" ")} ELSE 1 END)` : "1"
}

const snake = (key: string) =>
  key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)

/** A short fingerprint of the config, to notice when it changed. */
export function configVersion(config: PointsConfig): string {
  const text = JSON.stringify([
    STAT_KEYS.map((key) => config.points[key]),
    config.levels.map((level) => level.min),
  ])
  let hash = 5381
  for (let i = 0; i < text.length; i++)
    hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0
  return hash.toString(36)
}
