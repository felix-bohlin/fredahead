import { describe, expect, it } from "vite-plus/test"
import { POINTS_CONFIG } from "../config/points.ts"
import {
  configProblems,
  configVersion,
  levelFor,
  levelSql,
  type PointsConfig,
  pointsFor,
  pointsSql,
  STAT_KEYS,
  type Stats,
} from "./points.ts"

const zero = Object.fromEntries(STAT_KEYS.map((key) => [key, 0])) as Stats
const config: PointsConfig = {
  points: { ...zero, posts: 10, reactionsReceived: 1, friends: 5 },
  levels: [
    { min: 0, sv: "Nykomling", en: "Newcomer" },
    { min: 20, sv: "Stammis", en: "Regular" },
    { min: 50, sv: "Legend", en: "Legend" },
  ],
}

describe("the real points config", () => {
  it("is valid", () => {
    expect(configProblems(POINTS_CONFIG)).toEqual([])
  })
})

describe("config checks", () => {
  it("catches the usual mistakes", () => {
    expect(
      configProblems({
        points: { ...config.points, posts: -1, shouts: 1.5 },
        levels: [
          { min: 5, sv: "A", en: "A" },
          { min: 5, sv: "", en: "B" },
        ],
      }),
    ).toEqual([
      "points.posts must be a whole number ≥ 0",
      "points.shouts must be a whole number ≥ 0",
      "the first level must start at 0",
      "level 2 needs a Swedish and an English title",
      "level 2 must need more points than level 1",
    ])
    expect(configProblems({ ...config, levels: [] })).toEqual([
      "needs at least one level",
    ])
  })
})

describe("points and levels", () => {
  it("adds up weighted counters", () => {
    expect(
      pointsFor({ ...zero, posts: 2, reactionsReceived: 3, photos: 9 }, config),
    ).toBe(23)
  })

  it("finds the level, the next one and the progress between", () => {
    expect(levelFor(0, config)).toMatchObject({ number: 1, progress: 0 })
    expect(levelFor(35, config)).toMatchObject({
      number: 2,
      level: { sv: "Stammis" },
      next: { sv: "Legend" },
      progress: 0.5,
    })
    expect(levelFor(50, config)).toMatchObject({
      number: 3,
      next: null,
      progress: 1,
    })
    expect(levelFor(5000, config).number).toBe(3)
  })
})

describe("the SQL versions", () => {
  it("only sum counters that are worth something", () => {
    expect(pointsSql(config, "s")).toBe(
      "(s.posts * 10 + s.reactions_received * 1 + s.friends * 5)",
    )
    expect(pointsSql({ ...config, points: zero })).toBe("0")
  })

  it("pick the highest level reached", () => {
    const points = "(s.posts * 10 + s.reactions_received * 1 + s.friends * 5)"
    expect(levelSql(config, "s")).toBe(
      `(CASE WHEN ${points} >= 50 THEN 3 WHEN ${points} >= 20 THEN 2 ELSE 1 END)`,
    )
  })
})

describe("config version", () => {
  it("changes with weights or thresholds, not with titles", () => {
    const base = configVersion(config)
    expect(configVersion({ ...config })).toBe(base)
    expect(
      configVersion({
        ...config,
        levels: config.levels.map((l) => ({ ...l, sv: `${l.sv}!` })),
      }),
    ).toBe(base)
    expect(
      configVersion({ ...config, points: { ...config.points, posts: 11 } }),
    ).not.toBe(base)
    expect(
      configVersion({
        ...config,
        levels: [
          config.levels[0],
          { ...config.levels[1], min: 21 },
          config.levels[2],
        ],
      }),
    ).not.toBe(base)
  })
})
