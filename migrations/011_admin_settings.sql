CREATE TABLE admin_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  assistant_enabled boolean,
  assistant_model text CHECK (assistant_model IS NULL OR length(assistant_model) BETWEEN 1 AND 128),
  github_import_enabled boolean,
  updated_at timestamptz NOT NULL DEFAULT now()
);
