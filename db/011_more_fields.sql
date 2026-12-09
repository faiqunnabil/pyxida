ALTER TABLE opportunities DROP CONSTRAINT IF EXISTS opportunities_field_check;
ALTER TABLE opportunities ADD CONSTRAINT opportunities_field_check
  CHECK (field IN ('software', 'mobile', 'cloud-infrastructure', 'networking', 'iot', 'ui-ux', 'product', '2d-art'));
