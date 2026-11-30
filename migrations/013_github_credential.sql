CREATE TABLE github_credential (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  encrypted_token text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
