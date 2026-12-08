ALTER TABLE opportunities DROP CONSTRAINT IF EXISTS opportunities_category_check;
ALTER TABLE opportunities ADD CONSTRAINT opportunities_category_check
  CHECK (category IN ('internship', 'full-time', 'contract', 'conference', 'exchange', 'scholarship', 'fellowship', 'workshop', 'competition', 'other'));

UPDATE opportunities
SET category = 'competition'
WHERE category = 'other'
  AND source_key IN (
    'techcomfest-web-application',
    'tech-league-software-development',
    'ugm-national-networking-competition',
    'icpc-indonesia-national-contest',
    'makassar-hackathon'
  );
