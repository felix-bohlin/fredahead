-- Photo albums are gone: photos only come with posts now. Album photos go the
-- way a deleted photo does (its subject first; triggers fix counts, take its
-- comments, reactions and notifications along and queue the R2 files for the
-- cron sweep). Then the albums themselves and their "photos added" events.
-- `albums` and `photos.album_id` stay, empty: SQLite can't drop a
-- foreign-key column without rebuilding `photos` and its triggers.
DELETE FROM `subjects` WHERE `id` IN (SELECT `id` FROM `photos` WHERE `album_id` IS NOT NULL);--> statement-breakpoint
DELETE FROM `albums`;--> statement-breakpoint
DELETE FROM `activities` WHERE `kind` = 'photos';--> statement-breakpoint
DROP INDEX `photos_album`;
