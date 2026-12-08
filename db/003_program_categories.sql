ALTER TABLE opportunities DROP CONSTRAINT IF EXISTS opportunities_category_check;
ALTER TABLE opportunities ADD CONSTRAINT opportunities_category_check
  CHECK (category IN ('internship', 'full-time', 'contract', 'conference', 'exchange', 'scholarship', 'fellowship', 'workshop', 'other'));
