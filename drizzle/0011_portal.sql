-- Portalen: a second site style for each member, and a mood next to the status.
ALTER TABLE `users` ADD `status_mood` text;--> statement-breakpoint
ALTER TABLE `users` ADD `site_style` text DEFAULT 'sticker' NOT NULL;
