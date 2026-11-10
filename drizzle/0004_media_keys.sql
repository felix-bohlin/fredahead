-- Media keys lose their extension: the browser sends WebP where it can encode it
-- and JPEG where it can't (Safari), and R2 keeps the real content type.
-- Photos: p/<key>/f (full) and p/<key>/t (thumbnail). Avatars: a/<key>/f, a/<key>/t.
DROP TRIGGER photos_delete;
--> statement-breakpoint
CREATE TRIGGER photos_delete AFTER DELETE ON photos BEGIN
  UPDATE user_stats SET photos = MAX(photos - (OLD.state = 'ready'), 0)
    WHERE user_id = OLD.uploader_id;
  INSERT OR IGNORE INTO r2_trash (key, created_at) VALUES
    ('p/' || OLD.key || '/f', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
    ('p/' || OLD.key || '/t', CAST(strftime('%s', 'now') AS INTEGER) * 1000);
  DELETE FROM subjects WHERE id = OLD.id;
END;
--> statement-breakpoint
-- A replaced or removed avatar goes to the R2 trash.
CREATE TRIGGER users_avatar_trash AFTER UPDATE OF avatar_key ON users
  WHEN OLD.avatar_key IS NOT NULL AND OLD.avatar_key IS NOT NEW.avatar_key BEGIN
  INSERT OR IGNORE INTO r2_trash (key, created_at) VALUES
    ('a/' || OLD.avatar_key || '/f', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
    ('a/' || OLD.avatar_key || '/t', CAST(strftime('%s', 'now') AS INTEGER) * 1000);
END;
