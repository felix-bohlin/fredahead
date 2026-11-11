-- Typing indicators: each person's "typing until" time on the rows a chat
-- already reads (no new table, no extra reads). See domain/messages.ts.
ALTER TABLE `group_members` ADD `typing_until` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `pm_conversations` ADD `low_typing_until` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `pm_conversations` ADD `high_typing_until` integer DEFAULT 0 NOT NULL;