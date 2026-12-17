-- Feature requests (Waifu Dungeon-style feature tree).
-- Idempotent: the store re-runs schema + migrations on every boot.

-- Feature requests (migration 009; kept here for fresh installs).
-- Modeled on Waifu Dungeon's feature tree: bug/feature/QoL requests with
-- upvotes, comments, comment upvotes, and an admin-driven status.
CREATE TABLE IF NOT EXISTS feature_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL CHECK (category IN ('bug', 'feature', 'QoL')),
  status TEXT NOT NULL DEFAULT 'Request' CHECK (status IN (
    'Request', 'Rejected', 'Working on it', 'Added partially', 'Finished'
  )),
  title TEXT NOT NULL,
  text_content TEXT NOT NULL,
  created_by TEXT REFERENCES players(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS feature_requests_created_idx
  ON feature_requests (created_at DESC);
CREATE INDEX IF NOT EXISTS feature_requests_category_status_idx
  ON feature_requests (category, status);
CREATE TABLE IF NOT EXISTS feature_request_upvotes (
  feature_id UUID NOT NULL REFERENCES feature_requests(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (feature_id, player_id)
);
CREATE TABLE IF NOT EXISTS feature_request_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  feature_id UUID NOT NULL REFERENCES feature_requests(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES players(id) ON DELETE SET NULL,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS feature_request_comments_feature_idx
  ON feature_request_comments (feature_id, created_at ASC);
CREATE TABLE IF NOT EXISTS feature_request_comment_upvotes (
  comment_id UUID NOT NULL REFERENCES feature_request_comments(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (comment_id, player_id)
);
