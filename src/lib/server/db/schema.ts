/**
 * Fredahead's D1 schema.
 *
 * Conventions
 * - Ids are app-generated time-ordered integers (domain/ids.ts), except
 *   tables keyed by a token hash or a natural key.
 * - Timestamps are INTEGER milliseconds since the epoch (UTC).
 * - Tokens are never stored, only their SHA-256 (hex).
 * - Every secondary index costs a row write on D1, so indexes are the
 *   minimum the queries need.
 * - Counters (user_stats, subjects.reaction_counts / comment_count) are kept
 *   by triggers in drizzle/*_triggers.sql, never by app code.
 *
 * Polymorphic targets: everything people can react to or comment on (posts,
 * comments, photos, PM messages) has a row in `subjects` with the same id.
 * Reactions, comments, notifications and activities point at subject_id, so
 * deletes cascade with real foreign keys.
 */
import { sql } from "drizzle-orm"
import {
  type AnySQLiteColumn,
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core"
import type { ProfileTheme } from "../../domain/profile-theme.ts"
import { REACTION_IDS } from "../../domain/reactions.ts"

// ─── Settings and plumbing ─────────────────────────────────────────────────

/** Runtime settings that change without a deploy (e.g. pulse minimum). */
export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).notNull(),
})

/**
 * Never holds rows. `INSERT INTO batch_guard SELECT 0 WHERE NOT (<cond>)`
 * fails the CHECK when a precondition doesn't hold, which aborts the whole
 * D1 batch (D1 has no interactive transactions). See db/guard.ts.
 */
export const batchGuard = sqliteTable(
  "batch_guard",
  { ok: integer("ok").notNull() },
  (t) => [check("batch_guard_ok", sql`${t.ok} = 1`)],
)

/** R2 keys to delete, filled by a trigger when photos go; drained by cron. */
export const r2Trash = sqliteTable("r2_trash", {
  key: text("key").primaryKey(),
  createdAt: integer("created_at").notNull(),
})

// ─── People and auth ────────────────────────────────────────────────────────

export type { ProfileTheme }

export const users = sqliteTable(
  "users",
  {
    id: integer("id").primaryKey(),
    username: text("username").notNull(),
    displayName: text("display_name").notNull(),
    role: text("role", { enum: ["member", "admin"] })
      .notNull()
      .default("member"),
    status: text("status", { enum: ["placeholder", "active", "deleted"] })
      .notNull()
      .default("active"),
    isBirthdayPerson: integer("is_birthday_person", { mode: "boolean" })
      .notNull()
      .default(false),
    /** Hash of the reveal-day claim link; cleared once claimed. */
    claimTokenHash: text("claim_token_hash"),
    claimedAt: integer("claimed_at"),
    birthdayDay: integer("birthday_day"),
    birthdayMonth: integer("birthday_month"),
    locale: text("locale", { enum: ["sv", "en"] })
      .notNull()
      .default("sv"),
    profileTheme: text("profile_theme", { mode: "json" }).$type<ProfileTheme>(),
    presentation: text("presentation"),
    statusText: text("status_text"),
    /** The mood next to the status line ("Mitt humör", domain/moods.ts). */
    statusMood: text("status_mood"),
    statusAt: integer("status_at"),
    /** The whole site's look for this member (domain/site-style.ts). */
    siteStyle: text("site_style", { enum: ["sticker", "portal"] })
      .notNull()
      .default("sticker"),
    avatarKey: text("avatar_key"),
    bestFriendId: integer("best_friend_id").references(
      (): AnySQLiteColumn => users.id,
    ),
    bestFriendSince: integer("best_friend_since"),
    /** The highest level announced so far (domain/points.ts), so each level-up is posted once. */
    levelReached: integer("level_reached").notNull().default(1),
    invitedBy: integer("invited_by").references(
      (): AnySQLiteColumn => users.id,
    ),
    /** Invites allowed in use at once; null is the default (domain/limits.ts). Raised by admins. */
    inviteLimit: integer("invite_limit"),
    /** When the member asked admins for more invites; cleared when answered. */
    invitesRequestedAt: integer("invites_requested_at"),
    /** Random WebAuthn user handle (never the numeric id). */
    webauthnHandle: text("webauthn_handle").notNull(),
    createdAt: integer("created_at").notNull(),
    deletedAt: integer("deleted_at"),
  },
  (t) => [
    uniqueIndex("users_username").on(t.username),
    uniqueIndex("users_webauthn_handle").on(t.webauthnHandle),
    // Best friends are exclusive: nobody can be two people's best friend.
    uniqueIndex("users_best_friend")
      .on(t.bestFriendId)
      .where(sql`${t.bestFriendId} IS NOT NULL`),
    // Exactly one birthday person.
    uniqueIndex("users_birthday_person")
      .on(t.isBirthdayPerson)
      .where(sql`${t.isBirthdayPerson} = 1`),
    uniqueIndex("users_claim_token")
      .on(t.claimTokenHash)
      .where(sql`${t.claimTokenHash} IS NOT NULL`),
    check(
      "users_username_lowercase",
      sql`${t.username} = lower(${t.username})`,
    ),
    check(
      "users_not_own_best_friend",
      sql`${t.bestFriendId} IS NULL OR ${t.bestFriendId} <> ${t.id}`,
    ),
    check(
      "users_birthday",
      sql`(${t.birthdayDay} IS NULL AND ${t.birthdayMonth} IS NULL) OR (${t.birthdayDay} BETWEEN 1 AND 31 AND ${t.birthdayMonth} BETWEEN 1 AND 12)`,
    ),
    check(
      "users_profile_theme_json",
      sql`${t.profileTheme} IS NULL OR json_valid(${t.profileTheme})`,
    ),
  ],
)

/** Inputs to points and levels, and upload usage (domain/limits.ts); written only by triggers. */
export const userStats = sqliteTable("user_stats", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  posts: integer("posts").notNull().default(0),
  polls: integer("polls").notNull().default(0),
  wallPostsWritten: integer("wall_posts_written").notNull().default(0),
  wallPostsReceived: integer("wall_posts_received").notNull().default(0),
  commentsWritten: integer("comments_written").notNull().default(0),
  commentsReceived: integer("comments_received").notNull().default(0),
  reactionsGiven: integer("reactions_given").notNull().default(0),
  reactionsReceived: integer("reactions_received").notNull().default(0),
  photos: integer("photos").notNull().default(0),
  friends: integer("friends").notNull().default(0),
  uniqueVisitors: integer("unique_visitors").notNull().default(0),
  votes: integer("votes").notNull().default(0),
  shouts: integer("shouts").notNull().default(0),
  pmsSent: integer("pms_sent").notNull().default(0),
  /** Bytes of this member's photos in R2 (domain/limits.ts). */
  photoBytes: integer("photo_bytes").notNull().default(0),
  /** Uploads (photos and avatars) on UTC day `upload_day` (ms / 86400000). */
  uploadDay: integer("upload_day").notNull().default(0),
  uploadsToday: integer("uploads_today").notNull().default(0),
})

export const credentials = sqliteTable(
  "credentials",
  {
    /** WebAuthn credential id (base64url). */
    id: text("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** COSE public key, base64url (TEXT round-trips the same in D1, Miniflare and Node). */
    publicKey: text("public_key").notNull(),
    counter: integer("counter").notNull().default(0),
    transports: text("transports", { mode: "json" }).$type<string[]>(),
    deviceType: text("device_type"),
    backedUp: integer("backed_up", { mode: "boolean" })
      .notNull()
      .default(false),
    aaguid: text("aaguid"),
    label: text("label"),
    createdAt: integer("created_at").notNull(),
    lastUsedAt: integer("last_used_at"),
  },
  (t) => [index("credentials_user").on(t.userId)],
)

export const sessions = sqliteTable(
  "sessions",
  {
    /** SHA-256 (hex) of the session token in the cookie. */
    id: text("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdVia: text("created_via", {
      enum: ["passkey", "invite", "claim", "device_link", "admin_link"],
    }).notNull(),
    uaLabel: text("ua_label"),
    createdAt: integer("created_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
    refreshedAt: integer("refreshed_at"),
  },
  (t) => [index("sessions_user").on(t.userId)],
)

/** "Phone approves computer" requests. */
export const deviceLinks = sqliteTable(
  "device_links",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull(),
    pollSecretHash: text("poll_secret_hash").notNull(),
    status: text("status", {
      enum: ["pending", "approved", "denied", "consumed"],
    })
      .notNull()
      .default("pending"),
    approvedBy: integer("approved_by").references(() => users.id, {
      onDelete: "cascade",
    }),
    requesterLabel: text("requester_label"),
    requesterGeo: text("requester_geo"),
    ipHash: text("ip_hash"),
    createdAt: integer("created_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
    approvedAt: integer("approved_at"),
    consumedAt: integer("consumed_at"),
  },
  (t) => [
    uniqueIndex("device_links_pending_code")
      .on(t.code)
      .where(sql`${t.status} = 'pending'`),
  ],
)

export const adminLoginLinks = sqliteTable("admin_login_links", {
  tokenHash: text("token_hash").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  /** Null when made by the CI "Admin login link" workflow. */
  createdBy: integer("created_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: integer("created_at").notNull(),
  expiresAt: integer("expires_at").notNull(),
  usedAt: integer("used_at"),
  /**
   * For links that land where others can read them (the workflow's run
   * summary): the hash of the token and a passphrase, which using the link
   * asks for. Null: no passphrase.
   */
  passphraseHash: text("passphrase_hash"),
  /** Wrong passphrases so far; the last allowed one uses the link up. */
  failedAttempts: integer("failed_attempts").notNull().default(0),
})

export const invites = sqliteTable(
  "invites",
  {
    tokenHash: text("token_hash").primaryKey(),
    inviterId: integer("inviter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    note: text("note"),
    createdAt: integer("created_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
    usedAt: integer("used_at"),
    usedBy: integer("used_by").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (t) => [index("invites_inviter").on(t.inviterId)],
)

// ─── Social graph ───────────────────────────────────────────────────────────

/** One row per pair, stored low id first. */
export const friendships = sqliteTable(
  "friendships",
  {
    userLow: integer("user_low")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    userHigh: integer("user_high")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userLow, t.userHigh] }),
    index("friendships_high").on(t.userHigh),
    check("friendships_ordered", sql`${t.userLow} < ${t.userHigh}`),
  ],
)

export const friendRequests = sqliteTable(
  "friend_requests",
  {
    fromId: integer("from_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    toId: integer("to_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.fromId, t.toId] }),
    index("friend_requests_to").on(t.toId),
    check("friend_requests_not_self", sql`${t.fromId} <> ${t.toId}`),
  ],
)

/** At most one outgoing best-friend request per person. */
export const bfRequests = sqliteTable(
  "bf_requests",
  {
    fromId: integer("from_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    toId: integer("to_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("bf_requests_to").on(t.toId),
    check("bf_requests_not_self", sql`${t.fromId} <> ${t.toId}`),
  ],
)

/** Past and present best-friend pairs, to detect "Friendship regained". */
export const bfHistory = sqliteTable(
  "bf_history",
  {
    id: integer("id").primaryKey(),
    userLow: integer("user_low")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    userHigh: integer("user_high")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    startedAt: integer("started_at").notNull(),
    endedAt: integer("ended_at"),
    endedBy: integer("ended_by").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (t) => [
    index("bf_history_pair").on(t.userLow, t.userHigh),
    check("bf_history_ordered", sql`${t.userLow} < ${t.userHigh}`),
  ],
)

/** Latest visit per visitor per profile ("latest visitors", last 10). */
export const profileVisits = sqliteTable(
  "profile_visits",
  {
    profileId: integer("profile_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    visitorId: integer("visitor_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    visitedAt: integer("visited_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.profileId, t.visitorId] }),
    index("profile_visits_recent").on(t.profileId, t.visitedAt),
    check("profile_visits_not_self", sql`${t.profileId} <> ${t.visitorId}`),
  ],
)

// ─── Content ────────────────────────────────────────────────────────────────

export type ReactionCounts = Partial<Record<string, number>>

export const subjects = sqliteTable(
  "subjects",
  {
    id: integer("id").primaryKey(),
    kind: text("kind", {
      enum: ["post", "comment", "photo", "message", "group_message"],
    }).notNull(),
    ownerId: integer("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reactionCounts: text("reaction_counts", { mode: "json" })
      .$type<ReactionCounts>()
      .notNull()
      .default(sql`'{}'`),
    commentCount: integer("comment_count").notNull().default(0),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    check(
      "subjects_reaction_counts_json",
      sql`json_valid(${t.reactionCounts})`,
    ),
  ],
)

export const posts = sqliteTable(
  "posts",
  {
    id: integer("id")
      .primaryKey()
      .references(() => subjects.id, { onDelete: "cascade" }),
    authorId: integer("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Set for wall posts (written on someone's profile). */
    wallOwnerId: integer("wall_owner_id").references(() => users.id, {
      onDelete: "cascade",
    }),
    kind: text("kind", { enum: ["text", "poll"] })
      .notNull()
      .default("text"),
    body: text("body").notNull(),
    pollEndsAt: integer("poll_ends_at"),
    editedAt: integer("edited_at"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("posts_wall")
      .on(t.wallOwnerId, t.id)
      .where(sql`${t.wallOwnerId} IS NOT NULL`),
    index("posts_author").on(t.authorId, t.id),
    // Polls are timeline posts only.
    check(
      "posts_poll_on_timeline",
      sql`${t.kind} = 'text' OR ${t.wallOwnerId} IS NULL`,
    ),
  ],
)

export const pollOptions = sqliteTable(
  "poll_options",
  {
    id: integer("id").primaryKey(),
    postId: integer("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    label: text("label").notNull(),
  },
  (t) => [index("poll_options_post").on(t.postId)],
)

export const pollVotes = sqliteTable(
  "poll_votes",
  {
    postId: integer("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    optionId: integer("option_id")
      .notNull()
      .references(() => pollOptions.id, { onDelete: "cascade" }),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.postId, t.userId] })],
)

/**
 * Retired: photo albums were removed (migration 0010 emptied this table).
 * Kept only because `photos.album_id` points here, and SQLite can't drop a
 * foreign-key column without rebuilding `photos` and its triggers.
 */
export const albums = sqliteTable(
  "albums",
  {
    id: integer("id").primaryKey(),
    /** Null for shared albums anyone can add to. */
    ownerId: integer("owner_id").references(() => users.id, {
      onDelete: "cascade",
    }),
    kind: text("kind", { enum: ["personal", "shared"] }).notNull(),
    title: text("title").notNull(),
    coverPhotoId: integer("cover_photo_id"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("albums_owner").on(t.ownerId),
    check(
      "albums_owner_matches_kind",
      sql`(${t.kind} = 'shared') = (${t.ownerId} IS NULL)`,
    ),
  ],
)

export const photos = sqliteTable(
  "photos",
  {
    id: integer("id")
      .primaryKey()
      .references(() => subjects.id, { onDelete: "cascade" }),
    uploaderId: integer("uploader_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Retired with albums: always null. */
    albumId: integer("album_id").references(() => albums.id, {
      onDelete: "cascade",
    }),
    /** R2 objects p/<key>/f (full) and p/<key>/t (thumbnail); WebP or JPEG. */
    key: text("key").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    bytes: integer("bytes").notNull(),
    caption: text("caption"),
    /** Composer uploads stay unattached until their post is saved. */
    state: text("state", { enum: ["unattached", "ready"] }).notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    uniqueIndex("photos_key").on(t.key),
    index("photos_unattached")
      .on(t.createdAt)
      .where(sql`${t.state} = 'unattached'`),
  ],
)

export const postPhotos = sqliteTable(
  "post_photos",
  {
    postId: integer("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    photoId: integer("photo_id")
      .notNull()
      .references(() => photos.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
  },
  (t) => [primaryKey({ columns: [t.postId, t.photoId] })],
)

export const comments = sqliteTable(
  "comments",
  {
    id: integer("id")
      .primaryKey()
      .references(() => subjects.id, { onDelete: "cascade" }),
    /** The subject commented on (post, photo). */
    parentId: integer("parent_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    authorId: integer("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    editedAt: integer("edited_at"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("comments_parent").on(t.parentId, t.id)],
)

export const reactions = sqliteTable(
  "reactions",
  {
    subjectId: integer("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    emoji: text("emoji").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.subjectId, t.userId, t.emoji] }),
    // "Which of these did I react to?" for a page of subjects.
    index("reactions_user").on(t.userId, t.subjectId),
    check(
      "reactions_emoji",
      sql.raw(`emoji IN (${REACTION_IDS.map((id) => `'${id}'`).join(", ")})`),
    ),
  ],
)

/** One per pair of people (low id first). Read pointers live on the row. */
export const pmConversations = sqliteTable(
  "pm_conversations",
  {
    id: integer("id").primaryKey(),
    userLow: integer("user_low")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    userHigh: integer("user_high")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lastMessageId: integer("last_message_id"),
    lastSenderId: integer("last_sender_id"),
    lowLastReadId: integer("low_last_read_id").notNull().default(0),
    highLastReadId: integer("high_last_read_id").notNull().default(0),
    /** Each side's "typing" until this time (ms); 0 when not. */
    lowTypingUntil: integer("low_typing_until").notNull().default(0),
    highTypingUntil: integer("high_typing_until").notNull().default(0),
    /** Each side's last Knuff (a nudge that shakes the other's screen), ms; 0 for never. */
    lowKnuffAt: integer("low_knuff_at").notNull().default(0),
    highKnuffAt: integer("high_knuff_at").notNull().default(0),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("pm_conversations_pair").on(t.userLow, t.userHigh),
    index("pm_conversations_high").on(t.userHigh),
    check("pm_conversations_ordered", sql`${t.userLow} < ${t.userHigh}`),
  ],
)

export const pmMessages = sqliteTable(
  "pm_messages",
  {
    id: integer("id")
      .primaryKey()
      .references(() => subjects.id, { onDelete: "cascade" }),
    conversationId: integer("conversation_id")
      .notNull()
      .references(() => pmConversations.id, { onDelete: "cascade" }),
    senderId: integer("sender_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    editedAt: integer("edited_at"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("pm_messages_conversation").on(t.conversationId, t.id)],
)

/**
 * Knuffs (MSN's nudge) in 1:1 chats, as lines in the thread. Their own
 * table, so a Knuff never counts as unread, never becomes the inbox's last
 * message and can't be deleted like one. Ids come from the same clock as
 * messages, so they sort into a thread by id.
 */
export const pmKnuffs = sqliteTable(
  "pm_knuffs",
  {
    id: integer("id").primaryKey(),
    conversationId: integer("conversation_id")
      .notNull()
      .references(() => pmConversations.id, { onDelete: "cascade" }),
    senderId: integer("sender_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("pm_knuffs_conversation").on(t.conversationId, t.id)],
)

/**
 * Group chats: any member can add people, rename it, or leave; it's gone
 * when the last one leaves. Each member's read pointer is on their row.
 */
export const groupChats = sqliteTable("group_chats", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  createdBy: integer("created_by").references(() => users.id, {
    onDelete: "set null",
  }),
  lastMessageId: integer("last_message_id"),
  lastSenderId: integer("last_sender_id"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
})

export const groupMembers = sqliteTable(
  "group_members",
  {
    groupId: integer("group_id")
      .notNull()
      .references(() => groupChats.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lastReadId: integer("last_read_id").notNull().default(0),
    /** "Typing" until this time (ms); 0 when not. */
    typingUntil: integer("typing_until").notNull().default(0),
    joinedAt: integer("joined_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.groupId, t.userId] }),
    // "My groups" (inbox, unread badge).
    index("group_members_user").on(t.userId),
  ],
)

/**
 * Messages in a group, and the lines between them ("Anna lade till Erik").
 * Texts are subjects (reactions); so are the lines, to share the id space.
 */
export const groupMessages = sqliteTable(
  "group_messages",
  {
    id: integer("id")
      .primaryKey()
      .references(() => subjects.id, { onDelete: "cascade" }),
    groupId: integer("group_id")
      .notNull()
      .references(() => groupChats.id, { onDelete: "cascade" }),
    senderId: integer("sender_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind", {
      enum: ["text", "created", "added", "left", "renamed"],
    })
      .notNull()
      .default("text"),
    body: text("body").notNull(),
    /** Lines: who was added (`userIds`), or the new name. */
    data: text("data", { mode: "json" }).$type<Record<string, unknown>>(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("group_messages_group").on(t.groupId, t.id)],
)

/**
 * Web Push: one row per device that said yes. Pushes carry no payload, so
 * the endpoint is all that's needed to send; the keys are kept in case
 * payloads are ever worth their CPU.
 */
export const pushSubscriptions = sqliteTable(
  "push_subscriptions",
  {
    endpoint: text("endpoint").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    p256dh: text("p256dh"),
    auth: text("auth"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("push_subscriptions_user").on(t.userId)],
)

export const shouts = sqliteTable("shouts", {
  id: integer("id").primaryKey(),
  authorId: integer("author_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  createdAt: integer("created_at").notNull(),
})

/** The home feed: timeline posts and compact events, newest id first. */
export const activities = sqliteTable(
  "activities",
  {
    id: integer("id").primaryKey(),
    kind: text("kind", {
      enum: [
        "post",
        "wall_post",
        "joined",
        "friends",
        "bf_new",
        "bf_ended",
        "bf_regained",
        "status",
        "level_up",
        "birthday",
        "poll_ended",
      ],
    }).notNull(),
    feedClass: text("feed_class", { enum: ["post", "event"] }).notNull(),
    actorId: integer("actor_id").references(() => users.id, {
      onDelete: "cascade",
    }),
    targetUserId: integer("target_user_id").references(() => users.id, {
      onDelete: "cascade",
    }),
    subjectId: integer("subject_id").references(() => subjects.id, {
      onDelete: "cascade",
    }),
    data: text("data", { mode: "json" }).$type<Record<string, unknown>>(),
    /** Lets repeated events merge, e.g. status:<actor>:<window>. */
    coalesceKey: text("coalesce_key"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    index("activities_class").on(t.feedClass, t.id),
    uniqueIndex("activities_coalesce")
      .on(t.coalesceKey)
      .where(sql`${t.coalesceKey} IS NOT NULL`),
  ],
)

export const notifications = sqliteTable(
  "notifications",
  {
    id: integer("id").primaryKey(),
    recipientId: integer("recipient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    /** One notification per group; new events update it and mark it unread. */
    groupKey: text("group_key").notNull(),
    actorId: integer("actor_id").references(() => users.id, {
      onDelete: "cascade",
    }),
    subjectId: integer("subject_id").references(() => subjects.id, {
      onDelete: "cascade",
    }),
    data: text("data", { mode: "json" }).$type<Record<string, unknown>>(),
    count: integer("count").notNull().default(1),
    readAt: integer("read_at"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("notifications_group").on(t.recipientId, t.groupKey),
    index("notifications_recent").on(t.recipientId, t.updatedAt),
    index("notifications_unread")
      .on(t.recipientId)
      .where(sql`${t.readAt} IS NULL`),
  ],
)
