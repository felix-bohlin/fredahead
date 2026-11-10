-- credentials.public_key BLOB -> TEXT (base64url). The table was empty in every
-- environment when this ran. No foreign keys point at credentials, so the
-- table can be rebuilt without D1's unsupported PRAGMA foreign_keys=OFF.
CREATE TABLE `__new_credentials` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`public_key` text NOT NULL,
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
INSERT INTO `__new_credentials`("id", "user_id", "public_key", "counter", "transports", "device_type", "backed_up", "aaguid", "label", "created_at", "last_used_at") SELECT "id", "user_id", "public_key", "counter", "transports", "device_type", "backed_up", "aaguid", "label", "created_at", "last_used_at" FROM `credentials`;--> statement-breakpoint
DROP TABLE `credentials`;--> statement-breakpoint
ALTER TABLE `__new_credentials` RENAME TO `credentials`;--> statement-breakpoint
CREATE INDEX `credentials_user` ON `credentials` (`user_id`);