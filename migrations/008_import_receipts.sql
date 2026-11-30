CREATE TABLE IF NOT EXISTS import_receipts (
  actor_digest bytea NOT NULL,
  idempotency_key text NOT NULL,
  request_digest bytea NOT NULL,
  package_name text NOT NULL,
  revision_id uuid NOT NULL REFERENCES prompt_revisions(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (actor_digest,idempotency_key)
);
