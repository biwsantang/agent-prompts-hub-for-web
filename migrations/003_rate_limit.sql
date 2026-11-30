CREATE TABLE IF NOT EXISTS assistant_usage (
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  minute timestamptz NOT NULL,
  requests integer NOT NULL CHECK (requests > 0),
  PRIMARY KEY (user_id, minute)
);
