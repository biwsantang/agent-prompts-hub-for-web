CREATE TABLE IF NOT EXISTS prompt_files (
  prompt_name text NOT NULL REFERENCES prompts(name) ON DELETE CASCADE,
  path text NOT NULL,
  content bytea NOT NULL,
  PRIMARY KEY (prompt_name, path)
);
