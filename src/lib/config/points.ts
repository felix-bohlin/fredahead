/**
 * ✏️ THE POINTS CONFIG: the one file to edit to tune points and levels.
 *
 * - `points`: how many points each thing is worth. 0 turns it off.
 * - `levels`: lowest first; `min` is the points needed to reach it. The
 *   first level must start at 0. Titles in Swedish and English.
 *
 * Points are worked out from everyone's activity whenever they're shown, so
 * a change here applies to all past activity at once. People who end up on
 * a higher level after a change move up quietly (no flood of "level up!"
 * posts); after that, level-ups are announced in the feed as usual.
 *
 * These are placeholders until the real values are chosen. A test checks
 * the file (whole numbers, levels in order, both titles).
 */
import type { PointsConfig } from "#lib/domain/points.ts"

export const POINTS_CONFIG = {
  points: {
    posts: 10,
    polls: 10,
    wallPostsWritten: 5,
    wallPostsReceived: 3,
    commentsWritten: 2,
    commentsReceived: 1,
    reactionsGiven: 1,
    reactionsReceived: 1,
    photos: 3,
    friends: 5,
    uniqueVisitors: 1,
    votes: 1,
    shouts: 1,
    pmsSent: 0,
  },
  levels: [
    { min: 0, sv: "Nykomling", en: "Newcomer" },
    { min: 25, sv: "Hälsar på", en: "Visitor" },
    { min: 75, sv: "Stammis", en: "Regular" },
    { min: 150, sv: "Kändis", en: "Local celebrity" },
    { min: 300, sv: "Partyprisse", en: "Party animal" },
    { min: 600, sv: "Legend", en: "Legend" },
    { min: 1200, sv: "Fredahead", en: "Fredahead" },
  ],
} satisfies PointsConfig
