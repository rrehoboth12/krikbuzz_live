CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('fan', 'admin')) DEFAULT 'fan',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE matches (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  team_a TEXT NOT NULL,
  team_b TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'live',
  current_innings INT NOT NULL DEFAULT 1,
  last_seq INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE balls (
  id BIGSERIAL PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  seq INT NOT NULL,
  innings INT NOT NULL,
  over_num INT NOT NULL,       -- 0-indexed over (e.g., 0 is the 1st over)
  ball_in_over INT NOT NULL,   -- legal ball count in over (1..6)
  batter TEXT NOT NULL,
  bowler TEXT NOT NULL,
  runs INT NOT NULL DEFAULT 0,
  extras INT NOT NULL DEFAULT 0,
  is_legal BOOLEAN NOT NULL DEFAULT TRUE,
  is_wicket BOOLEAN NOT NULL DEFAULT FALSE,
  wicket_type TEXT,
  commentary TEXT,             -- populated asynchronously by AI
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(match_id, seq)
);

CREATE INDEX idx_balls_match_seq ON balls(match_id, seq);

CREATE TABLE predictions (
  id BIGSERIAL PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  innings INT NOT NULL,
  over_num INT NOT NULL,
  bucket TEXT NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
  points_awarded INT,          -- NULL until over finishes; 10, 3, or 0
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(match_id, user_id, innings, over_num)
);

CREATE TABLE chat_messages (
  id BIGSERIAL PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_name TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);