CREATE TABLE IF NOT EXISTS client_tokens (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  digest bytea NOT NULL UNIQUE,
  scopes text[] NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
