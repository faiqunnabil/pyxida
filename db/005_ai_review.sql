ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS review jsonb
  CHECK (review IS NULL OR jsonb_typeof(review) = 'object');

CREATE TABLE IF NOT EXISTS llm_cache (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS llm_cache_created_idx ON llm_cache (created_at);
