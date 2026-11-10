-- Counters and cleanup kept by the database, never by app code.
-- Statements are separated by drizzle's breakpoint marker so tooling can
-- split them without parsing BEGIN…END bodies.
--
-- user_stats feeds points and levels; subjects.reaction_counts and
-- comment_count feed the UI. A weekly reconcile job recounts everything from
-- the source tables, so a counter can never drift for long.

-- Every user gets a stats row.
CREATE TRIGGER users_stats_insert AFTER INSERT ON users BEGIN
  INSERT INTO user_stats (user_id) VALUES (NEW.id);
END;
--> statement-breakpoint

-- ─── Subjects: a child going away removes its subject row ──────────────────
-- (which cascades to reactions, comments, notifications and activities).

CREATE TRIGGER posts_subject_delete AFTER DELETE ON posts BEGIN
  DELETE FROM subjects WHERE id = OLD.id;
END;
--> statement-breakpoint
CREATE TRIGGER comments_subject_delete AFTER DELETE ON comments BEGIN
  DELETE FROM subjects WHERE id = OLD.id;
END;
--> statement-breakpoint
CREATE TRIGGER pm_messages_subject_delete AFTER DELETE ON pm_messages BEGIN
  DELETE FROM subjects WHERE id = OLD.id;
END;
--> statement-breakpoint

-- Before a subject goes, take back what it earned its owner from others.
-- (Reactions and comments are cascade-deleted after this, when their own
-- triggers can no longer find the subject's owner.)
CREATE TRIGGER subjects_before_delete BEFORE DELETE ON subjects BEGIN
  UPDATE user_stats SET
    reactions_received = MAX(reactions_received - (
      SELECT COUNT(*) FROM reactions WHERE subject_id = OLD.id AND user_id <> OLD.owner_id
    ), 0),
    comments_received = MAX(comments_received - (
      SELECT COUNT(*) FROM comments WHERE parent_id = OLD.id AND author_id <> OLD.owner_id
    ), 0)
  WHERE user_id = OLD.owner_id;
END;
--> statement-breakpoint

-- ─── Reactions ──────────────────────────────────────────────────────────────

CREATE TRIGGER reactions_insert AFTER INSERT ON reactions BEGIN
  UPDATE subjects SET reaction_counts = json_set(
    reaction_counts,
    '$.' || NEW.emoji,
    COALESCE(json_extract(reaction_counts, '$.' || NEW.emoji), 0) + 1
  ) WHERE id = NEW.subject_id;
  UPDATE user_stats SET reactions_given = reactions_given + 1
    WHERE user_id = NEW.user_id;
  UPDATE user_stats SET reactions_received = reactions_received + 1
    WHERE user_id = (SELECT owner_id FROM subjects WHERE id = NEW.subject_id)
      AND user_id <> NEW.user_id;
END;
--> statement-breakpoint
CREATE TRIGGER reactions_delete AFTER DELETE ON reactions BEGIN
  UPDATE subjects SET reaction_counts = CASE
      WHEN COALESCE(json_extract(reaction_counts, '$.' || OLD.emoji), 0) <= 1
        THEN json_remove(reaction_counts, '$.' || OLD.emoji)
      ELSE json_set(
        reaction_counts,
        '$.' || OLD.emoji,
        json_extract(reaction_counts, '$.' || OLD.emoji) - 1
      )
    END
  WHERE id = OLD.subject_id;
  UPDATE user_stats SET reactions_given = MAX(reactions_given - 1, 0)
    WHERE user_id = OLD.user_id;
  UPDATE user_stats SET reactions_received = MAX(reactions_received - 1, 0)
    WHERE user_id = (SELECT owner_id FROM subjects WHERE id = OLD.subject_id)
      AND user_id <> OLD.user_id;
END;
--> statement-breakpoint

-- ─── Comments ───────────────────────────────────────────────────────────────

CREATE TRIGGER comments_insert AFTER INSERT ON comments BEGIN
  UPDATE subjects SET comment_count = comment_count + 1 WHERE id = NEW.parent_id;
  UPDATE user_stats SET comments_written = comments_written + 1
    WHERE user_id = NEW.author_id;
  UPDATE user_stats SET comments_received = comments_received + 1
    WHERE user_id = (SELECT owner_id FROM subjects WHERE id = NEW.parent_id)
      AND user_id <> NEW.author_id;
END;
--> statement-breakpoint
CREATE TRIGGER comments_stats_delete AFTER DELETE ON comments BEGIN
  UPDATE subjects SET comment_count = MAX(comment_count - 1, 0) WHERE id = OLD.parent_id;
  UPDATE user_stats SET comments_written = MAX(comments_written - 1, 0)
    WHERE user_id = OLD.author_id;
  UPDATE user_stats SET comments_received = MAX(comments_received - 1, 0)
    WHERE user_id = (SELECT owner_id FROM subjects WHERE id = OLD.parent_id)
      AND user_id <> OLD.author_id;
END;
--> statement-breakpoint

-- ─── Posts (timeline posts, polls, wall posts) ──────────────────────────────

CREATE TRIGGER posts_stats_insert AFTER INSERT ON posts BEGIN
  UPDATE user_stats SET
    posts = posts + (NEW.wall_owner_id IS NULL),
    polls = polls + (NEW.kind = 'poll'),
    wall_posts_written = wall_posts_written + (NEW.wall_owner_id IS NOT NULL)
  WHERE user_id = NEW.author_id;
  UPDATE user_stats SET wall_posts_received = wall_posts_received + 1
    WHERE user_id = NEW.wall_owner_id AND NEW.wall_owner_id <> NEW.author_id;
END;
--> statement-breakpoint
CREATE TRIGGER posts_stats_delete AFTER DELETE ON posts BEGIN
  UPDATE user_stats SET
    posts = MAX(posts - (OLD.wall_owner_id IS NULL), 0),
    polls = MAX(polls - (OLD.kind = 'poll'), 0),
    wall_posts_written = MAX(wall_posts_written - (OLD.wall_owner_id IS NOT NULL), 0)
  WHERE user_id = OLD.author_id;
  UPDATE user_stats SET wall_posts_received = MAX(wall_posts_received - 1, 0)
    WHERE user_id = OLD.wall_owner_id AND OLD.wall_owner_id <> OLD.author_id;
END;
--> statement-breakpoint

-- ─── Photos (count once ready; R2 cleanup on delete) ────────────────────────

CREATE TRIGGER photos_stats_insert AFTER INSERT ON photos WHEN NEW.state = 'ready' BEGIN
  UPDATE user_stats SET photos = photos + 1 WHERE user_id = NEW.uploader_id;
END;
--> statement-breakpoint
CREATE TRIGGER photos_stats_ready AFTER UPDATE OF state ON photos
  WHEN OLD.state <> 'ready' AND NEW.state = 'ready' BEGIN
  UPDATE user_stats SET photos = photos + 1 WHERE user_id = NEW.uploader_id;
END;
--> statement-breakpoint
CREATE TRIGGER photos_delete AFTER DELETE ON photos BEGIN
  UPDATE user_stats SET photos = MAX(photos - (OLD.state = 'ready'), 0)
    WHERE user_id = OLD.uploader_id;
  INSERT OR IGNORE INTO r2_trash (key, created_at) VALUES
    ('p/' || OLD.key || '/f.webp', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
    ('p/' || OLD.key || '/t.webp', CAST(strftime('%s', 'now') AS INTEGER) * 1000);
  DELETE FROM subjects WHERE id = OLD.id;
END;
--> statement-breakpoint

-- ─── Friends, votes, shouts, PMs, visits ────────────────────────────────────

CREATE TRIGGER friendships_insert AFTER INSERT ON friendships BEGIN
  UPDATE user_stats SET friends = friends + 1
    WHERE user_id IN (NEW.user_low, NEW.user_high);
END;
--> statement-breakpoint
CREATE TRIGGER friendships_delete AFTER DELETE ON friendships BEGIN
  UPDATE user_stats SET friends = MAX(friends - 1, 0)
    WHERE user_id IN (OLD.user_low, OLD.user_high);
END;
--> statement-breakpoint
CREATE TRIGGER poll_votes_insert AFTER INSERT ON poll_votes BEGIN
  UPDATE user_stats SET votes = votes + 1 WHERE user_id = NEW.user_id;
END;
--> statement-breakpoint
CREATE TRIGGER poll_votes_delete AFTER DELETE ON poll_votes BEGIN
  UPDATE user_stats SET votes = MAX(votes - 1, 0) WHERE user_id = OLD.user_id;
END;
--> statement-breakpoint
CREATE TRIGGER shouts_insert AFTER INSERT ON shouts BEGIN
  UPDATE user_stats SET shouts = shouts + 1 WHERE user_id = NEW.author_id;
END;
--> statement-breakpoint
CREATE TRIGGER shouts_delete AFTER DELETE ON shouts BEGIN
  UPDATE user_stats SET shouts = MAX(shouts - 1, 0) WHERE user_id = OLD.author_id;
END;
--> statement-breakpoint
CREATE TRIGGER pm_messages_insert AFTER INSERT ON pm_messages BEGIN
  UPDATE user_stats SET pms_sent = pms_sent + 1 WHERE user_id = NEW.sender_id;
END;
--> statement-breakpoint
CREATE TRIGGER pm_messages_stats_delete AFTER DELETE ON pm_messages BEGIN
  UPDATE user_stats SET pms_sent = MAX(pms_sent - 1, 0) WHERE user_id = OLD.sender_id;
END;
--> statement-breakpoint
-- Only the first visit counts; later visits just move visited_at.
CREATE TRIGGER profile_visits_insert AFTER INSERT ON profile_visits BEGIN
  UPDATE user_stats SET unique_visitors = unique_visitors + 1
    WHERE user_id = NEW.profile_id;
END;
