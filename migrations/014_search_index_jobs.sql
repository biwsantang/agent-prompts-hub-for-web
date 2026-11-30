-- Derived search jobs share the catalog transaction and can be rebuilt.
CREATE SEQUENCE search_generation_seq;
CREATE TABLE search_index_jobs (
  prompt_name text PRIMARY KEY REFERENCES prompts(name) ON DELETE CASCADE,
  generation bigint NOT NULL DEFAULT nextval('search_generation_seq'),
  indexed_generation bigint,
  indexed_id text,
  index_key text,
  lease_id uuid,
  lease_until timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE search_index_vectors (
  prompt_name text NOT NULL,
  index_key text NOT NULL,
  vector_id text NOT NULL,
  PRIMARY KEY(index_key, vector_id)
);
CREATE INDEX search_index_vectors_prompt_idx ON search_index_vectors(prompt_name,index_key);
CREATE FUNCTION enqueue_prompt_index() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO search_index_jobs(prompt_name) VALUES (NEW.name)
  ON CONFLICT(prompt_name) DO UPDATE SET generation=nextval('search_generation_seq'), lease_id=NULL, lease_until=NULL, attempts=0, last_error=NULL, updated_at=now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER prompt_index_insert AFTER INSERT ON prompts FOR EACH ROW EXECUTE FUNCTION enqueue_prompt_index();
CREATE TRIGGER prompt_index_update AFTER UPDATE OF description,body,metadata,archived_at ON prompts FOR EACH ROW EXECUTE FUNCTION enqueue_prompt_index();
INSERT INTO search_index_jobs(prompt_name) SELECT name FROM prompts ON CONFLICT DO NOTHING;
