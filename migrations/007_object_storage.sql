ALTER TABLE prompt_files ADD COLUMN IF NOT EXISTS object_key text;
ALTER TABLE prompt_revision_files ADD COLUMN IF NOT EXISTS object_key text;
ALTER TABLE prompt_files ALTER COLUMN content DROP NOT NULL;
ALTER TABLE prompt_revision_files ALTER COLUMN content DROP NOT NULL;
ALTER TABLE prompt_files ADD CONSTRAINT prompt_files_content_present CHECK ((content IS NOT NULL) <> (object_key IS NOT NULL));
ALTER TABLE prompt_revision_files ADD CONSTRAINT prompt_revision_files_content_present CHECK ((content IS NOT NULL) <> (object_key IS NOT NULL));
