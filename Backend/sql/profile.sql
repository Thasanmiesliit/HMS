-- Run this ONCE on the hms database. Adds each doctor's regular working days (the "Weekly availability" on the
-- Doctor Profile page). Seven characters, Monday first: 1 = works, 0 = off. Default is Monday to Friday. Safe to run again.
ALTER TABLE doctors ADD COLUMN IF NOT EXISTS work_days VARCHAR(7) NOT NULL DEFAULT '1111100';
DO $$ BEGIN
  ALTER TABLE doctors ADD CONSTRAINT doctors_work_days_check CHECK (work_days ~ '^[01]{7}$' AND work_days <> '0000000');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
