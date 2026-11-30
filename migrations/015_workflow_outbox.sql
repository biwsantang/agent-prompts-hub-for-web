-- Workflow SDK owns execution and retry leases; retain only the transactional outbox.
CREATE OR REPLACE FUNCTION enqueue_prompt_index() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO search_index_jobs(prompt_name) VALUES (NEW.name)
  ON CONFLICT(prompt_name) DO UPDATE SET generation=nextval('search_generation_seq'), attempts=0, last_error=NULL, updated_at=now();
  RETURN NEW;
END;
$$;
ALTER TABLE search_index_jobs DROP COLUMN IF EXISTS lease_id;
ALTER TABLE search_index_jobs DROP COLUMN IF EXISTS lease_until;
