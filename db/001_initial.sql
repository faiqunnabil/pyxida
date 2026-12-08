CREATE TABLE IF NOT EXISTS opportunities (
  id text PRIMARY KEY,
  source_key text NOT NULL,
  category text NOT NULL CHECK (category IN ('internship', 'conference', 'exchange', 'other')),
  subtype text NOT NULL,
  title text NOT NULL,
  organization text NOT NULL,
  location text NOT NULL,
  region text NOT NULL CHECK (region IN ('indonesia', 'international')),
  featured boolean NOT NULL,
  description text NOT NULL,
  deadline timestamptz,
  verified_at timestamptz NOT NULL,
  listing_url text NOT NULL UNIQUE CHECK (listing_url LIKE 'https://%'),
  application_url text NOT NULL CHECK (application_url LIKE 'https://%'),
  evidence jsonb NOT NULL CHECK (jsonb_typeof(evidence) = 'array' AND jsonb_array_length(evidence) >= 4)
);

CREATE INDEX IF NOT EXISTS opportunities_source_idx ON opportunities (source_key);
CREATE INDEX IF NOT EXISTS opportunities_freshness_idx ON opportunities (verified_at DESC, deadline);

CREATE TABLE IF NOT EXISTS verification_runs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  finished_at timestamptz NOT NULL DEFAULT now(),
  sources_ok integer NOT NULL CHECK (sources_ok >= 0),
  summary jsonb NOT NULL
);
