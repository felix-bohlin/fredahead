CREATE TABLE `activities` (
	`id` integer PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`feed_class` text NOT NULL,
	`actor_id` integer,
	`target_user_id` integer,
	`subject_id` integer,
	`data` text,
	`coalesce_key` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`subject_id`) REFERENCES `subjects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `activities_class` ON `activities` (`feed_class`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `activities_coalesce` ON `activities` (`coalesce_key`) WHERE "activities"."coalesce_key" IS NOT NULL;--> statement-breakpoint
CREATE TABLE `admin_login_links` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`created_by` integer,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `albums` (
	`id` integer PRIMARY KEY NOT NULL,
	`owner_id` integer,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`cover_photo_id` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "albums_owner_matches_kind" CHECK(("albums"."kind" = 'shared') = ("albums"."owner_id" IS NULL))
);
--> statement-breakpoint
CREATE INDEX `albums_owner` ON `albums` (`owner_id`);--> statement-breakpoint
CREATE TABLE `batch_guard` (
	`ok` integer NOT NULL,
	CONSTRAINT "batch_guard_ok" CHECK("batch_guard"."ok" = 1)
);
--> statement-breakpoint
CREATE TABLE `bf_history` (
	`id` integer PRIMARY KEY NOT NULL,
	`user_low` integer NOT NULL,
	`user_high` integer NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	`ended_by` integer,
	FOREIGN KEY (`user_low`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_high`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`ended_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "bf_history_ordered" CHECK("bf_history"."user_low" < "bf_history"."user_high")
);
--> statement-breakpoint
CREATE INDEX `bf_history_pair` ON `bf_history` (`user_low`,`user_high`);--> statement-breakpoint
CREATE TABLE `bf_requests` (
	`from_id` integer PRIMARY KEY NOT NULL,
	`to_id` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`from_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`to_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "bf_requests_not_self" CHECK("bf_requests"."from_id" <> "bf_requests"."to_id")
);
--> statement-breakpoint
CREATE INDEX `bf_requests_to` ON `bf_requests` (`to_id`);--> statement-breakpoint
CREATE TABLE `comments` (
	`id` integer PRIMARY KEY NOT NULL,
	`parent_id` integer NOT NULL,
	`author_id` integer NOT NULL,
	`body` text NOT NULL,
	`edited_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `subjects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`parent_id`) REFERENCES `subjects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `comments_parent` ON `comments` (`parent_id`,`id`);--> statement-breakpoint
CREATE TABLE `credentials` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`public_key` blob NOT NULL,
	`counter` integer DEFAULT 0 NOT NULL,
	`transports` text,
	`device_type` text,
	`backed_up` integer DEFAULT false NOT NULL,
	`aaguid` text,
	`label` text,
	`created_at` integer NOT NULL,
	`last_used_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `credentials_user` ON `credentials` (`user_id`);--> statement-breakpoint
CREATE TABLE `device_links` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`poll_secret_hash` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`approved_by` integer,
	`requester_label` text,
	`requester_geo` text,
	`ip_hash` text,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`approved_at` integer,
	`consumed_at` integer,
	FOREIGN KEY (`approved_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `device_links_pending_code` ON `device_links` (`code`) WHERE "device_links"."status" = 'pending';--> statement-breakpoint
CREATE TABLE `friend_requests` (
	`from_id` integer NOT NULL,
	`to_id` integer NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`from_id`, `to_id`),
	FOREIGN KEY (`from_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`to_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "friend_requests_not_self" CHECK("friend_requests"."from_id" <> "friend_requests"."to_id")
);
--> statement-breakpoint
CREATE INDEX `friend_requests_to` ON `friend_requests` (`to_id`);--> statement-breakpoint
CREATE TABLE `friendships` (
	`user_low` integer NOT NULL,
	`user_high` integer NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`user_low`, `user_high`),
	FOREIGN KEY (`user_low`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_high`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "friendships_ordered" CHECK("friendships"."user_low" < "friendships"."user_high")
);
--> statement-breakpoint
CREATE INDEX `friendships_high` ON `friendships` (`user_high`);--> statement-breakpoint
CREATE TABLE `invites` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`inviter_id` integer NOT NULL,
	`note` text,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`used_by` integer,
	FOREIGN KEY (`inviter_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`used_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `invites_inviter` ON `invites` (`inviter_id`);--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` integer PRIMARY KEY NOT NULL,
	`recipient_id` integer NOT NULL,
	`kind` text NOT NULL,
	`group_key` text NOT NULL,
	`actor_id` integer,
	`subject_id` integer,
	`data` text,
	`count` integer DEFAULT 1 NOT NULL,
	`read_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`recipient_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`subject_id`) REFERENCES `subjects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `notifications_group` ON `notifications` (`recipient_id`,`group_key`);--> statement-breakpoint
CREATE INDEX `notifications_recent` ON `notifications` (`recipient_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `notifications_unread` ON `notifications` (`recipient_id`) WHERE "notifications"."read_at" IS NULL;--> statement-breakpoint
CREATE TABLE `photos` (
	`id` integer PRIMARY KEY NOT NULL,
	`uploader_id` integer NOT NULL,
	`album_id` integer,
	`key` text NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`bytes` integer NOT NULL,
	`caption` text,
	`state` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `subjects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`uploader_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`album_id`) REFERENCES `albums`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `photos_key` ON `photos` (`key`);--> statement-breakpoint
CREATE INDEX `photos_album` ON `photos` (`album_id`,`id`);--> statement-breakpoint
CREATE INDEX `photos_unattached` ON `photos` (`created_at`) WHERE "photos"."state" = 'unattached';--> statement-breakpoint
CREATE TABLE `pm_conversations` (
	`id` integer PRIMARY KEY NOT NULL,
	`user_low` integer NOT NULL,
	`user_high` integer NOT NULL,
	`last_message_id` integer,
	`last_sender_id` integer,
	`low_last_read_id` integer DEFAULT 0 NOT NULL,
	`high_last_read_id` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_low`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_high`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "pm_conversations_ordered" CHECK("pm_conversations"."user_low" < "pm_conversations"."user_high")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pm_conversations_pair` ON `pm_conversations` (`user_low`,`user_high`);--> statement-breakpoint
CREATE INDEX `pm_conversations_high` ON `pm_conversations` (`user_high`);--> statement-breakpoint
CREATE TABLE `pm_messages` (
	`id` integer PRIMARY KEY NOT NULL,
	`conversation_id` integer NOT NULL,
	`sender_id` integer NOT NULL,
	`body` text NOT NULL,
	`edited_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `subjects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`conversation_id`) REFERENCES `pm_conversations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sender_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `pm_messages_conversation` ON `pm_messages` (`conversation_id`,`id`);--> statement-breakpoint
CREATE TABLE `poll_options` (
	`id` integer PRIMARY KEY NOT NULL,
	`post_id` integer NOT NULL,
	`position` integer NOT NULL,
	`label` text NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `poll_options_post` ON `poll_options` (`post_id`);--> statement-breakpoint
CREATE TABLE `poll_votes` (
	`post_id` integer NOT NULL,
	`user_id` integer NOT NULL,
	`option_id` integer NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`post_id`, `user_id`),
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`option_id`) REFERENCES `poll_options`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `post_photos` (
	`post_id` integer NOT NULL,
	`photo_id` integer NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`post_id`, `photo_id`),
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`photo_id`) REFERENCES `photos`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `posts` (
	`id` integer PRIMARY KEY NOT NULL,
	`author_id` integer NOT NULL,
	`wall_owner_id` integer,
	`kind` text DEFAULT 'text' NOT NULL,
	`body` text NOT NULL,
	`poll_ends_at` integer,
	`edited_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `subjects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`wall_owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "posts_poll_on_timeline" CHECK("posts"."kind" = 'text' OR "posts"."wall_owner_id" IS NULL)
);
--> statement-breakpoint
CREATE INDEX `posts_wall` ON `posts` (`wall_owner_id`,`id`) WHERE "posts"."wall_owner_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `posts_author` ON `posts` (`author_id`,`id`);--> statement-breakpoint
CREATE TABLE `profile_visits` (
	`profile_id` integer NOT NULL,
	`visitor_id` integer NOT NULL,
	`visited_at` integer NOT NULL,
	PRIMARY KEY(`profile_id`, `visitor_id`),
	FOREIGN KEY (`profile_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`visitor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "profile_visits_not_self" CHECK("profile_visits"."profile_id" <> "profile_visits"."visitor_id")
);
--> statement-breakpoint
CREATE INDEX `profile_visits_recent` ON `profile_visits` (`profile_id`,`visited_at`);--> statement-breakpoint
CREATE TABLE `r2_trash` (
	`key` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `reactions` (
	`subject_id` integer NOT NULL,
	`user_id` integer NOT NULL,
	`emoji` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`subject_id`, `user_id`, `emoji`),
	FOREIGN KEY (`subject_id`) REFERENCES `subjects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "reactions_emoji" CHECK(emoji IN ('like', 'heart', 'joy', 'wow', 'sad', 'tada', 'cake', 'fire', 'peach', 'eggplant'))
);
--> statement-breakpoint
CREATE INDEX `reactions_user` ON `reactions` (`user_id`,`subject_id`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`created_via` text NOT NULL,
	`ua_label` text,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`refreshed_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessions_user` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `shouts` (
	`id` integer PRIMARY KEY NOT NULL,
	`author_id` integer NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `subjects` (
	`id` integer PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`owner_id` integer NOT NULL,
	`reaction_counts` text DEFAULT '{}' NOT NULL,
	`comment_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "subjects_reaction_counts_json" CHECK(json_valid("subjects"."reaction_counts"))
);
--> statement-breakpoint
CREATE TABLE `user_stats` (
	`user_id` integer PRIMARY KEY NOT NULL,
	`posts` integer DEFAULT 0 NOT NULL,
	`polls` integer DEFAULT 0 NOT NULL,
	`wall_posts_written` integer DEFAULT 0 NOT NULL,
	`wall_posts_received` integer DEFAULT 0 NOT NULL,
	`comments_written` integer DEFAULT 0 NOT NULL,
	`comments_received` integer DEFAULT 0 NOT NULL,
	`reactions_given` integer DEFAULT 0 NOT NULL,
	`reactions_received` integer DEFAULT 0 NOT NULL,
	`photos` integer DEFAULT 0 NOT NULL,
	`friends` integer DEFAULT 0 NOT NULL,
	`unique_visitors` integer DEFAULT 0 NOT NULL,
	`votes` integer DEFAULT 0 NOT NULL,
	`shouts` integer DEFAULT 0 NOT NULL,
	`pms_sent` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`display_name` text NOT NULL,
	`role` text DEFAULT 'member' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`is_birthday_person` integer DEFAULT false NOT NULL,
	`claim_token_hash` text,
	`claimed_at` integer,
	`birthday_day` integer,
	`birthday_month` integer,
	`locale` text DEFAULT 'sv' NOT NULL,
	`profile_theme` text,
	`presentation` text,
	`status_text` text,
	`status_at` integer,
	`avatar_key` text,
	`best_friend_id` integer,
	`best_friend_since` integer,
	`invited_by` integer,
	`webauthn_handle` text NOT NULL,
	`created_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`best_friend_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`invited_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "users_username_lowercase" CHECK("users"."username" = lower("users"."username")),
	CONSTRAINT "users_not_own_best_friend" CHECK("users"."best_friend_id" IS NULL OR "users"."best_friend_id" <> "users"."id"),
	CONSTRAINT "users_birthday" CHECK(("users"."birthday_day" IS NULL AND "users"."birthday_month" IS NULL) OR ("users"."birthday_day" BETWEEN 1 AND 31 AND "users"."birthday_month" BETWEEN 1 AND 12)),
	CONSTRAINT "users_profile_theme_json" CHECK("users"."profile_theme" IS NULL OR json_valid("users"."profile_theme"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_username` ON `users` (`username`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_webauthn_handle` ON `users` (`webauthn_handle`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_best_friend` ON `users` (`best_friend_id`) WHERE "users"."best_friend_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `users_birthday_person` ON `users` (`is_birthday_person`) WHERE "users"."is_birthday_person" = 1;--> statement-breakpoint
CREATE UNIQUE INDEX `users_claim_token` ON `users` (`claim_token_hash`) WHERE "users"."claim_token_hash" IS NOT NULL;