ALTER TABLE `admin_login_links` ADD `passphrase_hash` text;--> statement-breakpoint
ALTER TABLE `admin_login_links` ADD `failed_attempts` integer DEFAULT 0 NOT NULL;