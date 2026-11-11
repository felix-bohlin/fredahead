ALTER TABLE `user_stats` ADD `photo_bytes` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `user_stats` ADD `upload_day` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `user_stats` ADD `uploads_today` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `invite_limit` integer;--> statement-breakpoint
ALTER TABLE `users` ADD `invites_requested_at` integer;--> statement-breakpoint
-- Upload usage for the free-plan limits (src/lib/domain/limits.ts), kept by
-- triggers like the other counters: bytes of photos stored per member, and
-- uploads per UTC day (photos and avatars). Composer photos count from upload.
UPDATE user_stats SET photo_bytes = coalesce(
  (SELECT sum(bytes) FROM photos WHERE photos.uploader_id = user_stats.user_id), 0);
--> statement-breakpoint
CREATE TRIGGER photos_usage_insert AFTER INSERT ON photos BEGIN
  UPDATE user_stats SET
    photo_bytes = photo_bytes + NEW.bytes,
    uploads_today = CASE WHEN upload_day = NEW.created_at / 86400000
      THEN uploads_today + 1 ELSE 1 END,
    upload_day = NEW.created_at / 86400000
  WHERE user_id = NEW.uploader_id;
END;
--> statement-breakpoint
DROP TRIGGER photos_delete;
--> statement-breakpoint
CREATE TRIGGER photos_delete AFTER DELETE ON photos BEGIN
  UPDATE user_stats SET
    photos = MAX(photos - (OLD.state = 'ready'), 0),
    photo_bytes = MAX(photo_bytes - OLD.bytes, 0)
  WHERE user_id = OLD.uploader_id;
  INSERT OR IGNORE INTO r2_trash (key, created_at) VALUES
    ('p/' || OLD.key || '/f', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
    ('p/' || OLD.key || '/t', CAST(strftime('%s', 'now') AS INTEGER) * 1000);
  DELETE FROM subjects WHERE id = OLD.id;
END;
--> statement-breakpoint
-- A new avatar counts as an upload for whoever it belongs to (admins upload
-- the birthday person's placeholder avatar; they're exempt from the limit).
CREATE TRIGGER users_avatar_usage AFTER UPDATE OF avatar_key ON users
  WHEN NEW.avatar_key IS NOT NULL AND OLD.avatar_key IS NOT NEW.avatar_key BEGIN
  UPDATE user_stats SET
    uploads_today = CASE
      WHEN upload_day = CAST(strftime('%s', 'now') AS INTEGER) / 86400
      THEN uploads_today + 1 ELSE 1 END,
    upload_day = CAST(strftime('%s', 'now') AS INTEGER) / 86400
  WHERE user_id = NEW.id;
END;
