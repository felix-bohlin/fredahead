-- Knuff (MSN's nudge): each side's last one, on the row a chat already
-- reads, like typing (no new table). See domain/messages.ts.
ALTER TABLE `pm_conversations` ADD `low_knuff_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `pm_conversations` ADD `high_knuff_at` integer DEFAULT 0 NOT NULL;