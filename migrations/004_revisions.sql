ALTER TABLE prompts ADD COLUMN IF NOT EXISTS archived_at timestamptz;
CREATE TABLE IF NOT EXISTS prompt_revisions (
  id uuid PRIMARY KEY,
  prompt_name text NOT NULL REFERENCES prompts(name) ON DELETE CASCADE,
  description text NOT NULL,
  body text NOT NULL,
  metadata jsonb NOT NULL,
  source text NOT NULL,
  visibility text NOT NULL CHECK (visibility IN ('public', 'private')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS prompt_revision_files (
  revision_id uuid NOT NULL REFERENCES prompt_revisions(id) ON DELETE CASCADE,
  path text NOT NULL,
  content bytea NOT NULL,
  PRIMARY KEY (revision_id, path)
);
CREATE INDEX IF NOT EXISTS prompt_revisions_history ON prompt_revisions(prompt_name, created_at DESC);
