ALTER TABLE opportunities DROP CONSTRAINT IF EXISTS opportunities_category_check;
ALTER TABLE opportunities ADD CONSTRAINT opportunities_category_check
  CHECK (category IN ('internship', 'full-time', 'contract', 'conference', 'exchange', 'other'));

ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS field text
  CHECK (field IN ('software', 'cloud-infrastructure', 'networking', 'iot', '2d-art'));
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS work_mode text
  CHECK (work_mode IN ('onsite', 'remote', 'hybrid'));

CREATE INDEX IF NOT EXISTS opportunities_catalog_filter_idx ON opportunities (category, field, work_mode, region);
