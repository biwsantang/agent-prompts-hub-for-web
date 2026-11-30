CREATE INDEX IF NOT EXISTS prompts_search_index ON prompts USING gin(to_tsvector('simple', name || ' ' || description));
