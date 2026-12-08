CREATE TABLE IF NOT EXISTS discovered_sources (
  url text PRIMARY KEY CHECK (url LIKE 'https://%'),
  category text NOT NULL CHECK (category IN ('internship', 'full-time', 'contract', 'conference', 'exchange', 'scholarship', 'fellowship', 'workshop', 'competition', 'other')),
  organization text NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'rejected')),
  discovered_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS discovery_runs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  finished_at timestamptz NOT NULL DEFAULT now(),
  found integer NOT NULL CHECK (found >= 0)
);
