-- Per-user interface preferences (theme, language, level of detail), stored server-side so they follow the user.
ALTER TABLE users ADD COLUMN preferences jsonb NOT NULL DEFAULT '{}';
