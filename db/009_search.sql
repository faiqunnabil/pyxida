CREATE EXTENSION IF NOT EXISTS pg_trgm;

ALTER TABLE opportunities
  ADD COLUMN IF NOT EXISTS search tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', translate(title, '/', ' ')), 'A') ||
    setweight(to_tsvector('english', organization || ' ' || subtype || ' ' || coalesce(replace(field, '-', ' '), '')), 'B') ||
    setweight(to_tsvector('english', location), 'C') ||
    setweight(to_tsvector('english', description), 'D')
  ) STORED,
  ADD COLUMN IF NOT EXISTS search_text text GENERATED ALWAYS AS (
    lower(title || ' ' || organization || ' ' || location)
  ) STORED;

CREATE INDEX IF NOT EXISTS opportunities_search_idx ON opportunities USING gin (search);
CREATE INDEX IF NOT EXISTS opportunities_search_text_idx ON opportunities USING gin (search_text gin_trgm_ops);
