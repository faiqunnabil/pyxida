CREATE TABLE IF NOT EXISTS opportunity_sightings (
  id text PRIMARY KEY,
  first_seen_at timestamptz
);
INSERT INTO opportunity_sightings (id) SELECT id FROM opportunities ON CONFLICT DO NOTHING;
