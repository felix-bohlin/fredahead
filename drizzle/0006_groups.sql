CREATE TABLE `group_chats` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created_by` integer,
	`last_message_id` integer,
	`last_sender_id` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `group_members` (
	`group_id` integer NOT NULL,
	`user_id` integer NOT NULL,
	`last_read_id` integer DEFAULT 0 NOT NULL,
	`joined_at` integer NOT NULL,
	PRIMARY KEY(`group_id`, `user_id`),
	FOREIGN KEY (`group_id`) REFERENCES `group_chats`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `group_members_user` ON `group_members` (`user_id`);--> statement-breakpoint
CREATE TABLE `group_messages` (
	`id` integer PRIMARY KEY NOT NULL,
	`group_id` integer NOT NULL,
	`sender_id` integer NOT NULL,
	`kind` text DEFAULT 'text' NOT NULL,
	`body` text NOT NULL,
	`data` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `subjects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`group_id`) REFERENCES `group_chats`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sender_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `group_messages_group` ON `group_messages` (`group_id`,`id`);--> statement-breakpoint
-- Texts count as messages sent, for points. (No "delete my subject" trigger
-- like pm_messages has: one more of those on subjects' children makes every
-- subject delete overflow D1's trigger depth. Group messages are removed by
-- deleting their subject, and a group's subjects go before the group does.)
CREATE TRIGGER group_messages_insert AFTER INSERT ON group_messages WHEN NEW.kind = 'text' BEGIN
  UPDATE user_stats SET pms_sent = pms_sent + 1 WHERE user_id = NEW.sender_id;
END;
--> statement-breakpoint
CREATE TRIGGER group_messages_stats_delete AFTER DELETE ON group_messages WHEN OLD.kind = 'text' BEGIN
  UPDATE user_stats SET pms_sent = MAX(pms_sent - 1, 0) WHERE user_id = OLD.sender_id;
END;
