-- Appointments module: run once. Safe to run again.

-- 1. Allow all six statuses (the old table only knew confirmed / checked_in / scheduled)
DO $$
DECLARE c TEXT;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
           WHERE conrelid = 'appointments'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE appointments DROP CONSTRAINT %I', c);
  END LOOP;
  ALTER TABLE appointments ADD CONSTRAINT appointments_status_chk
    CHECK (status IN ('scheduled', 'confirmed', 'checked_in', 'in_progress', 'completed', 'cancelled'));
END $$;

-- 2. Make "show this day" and "show this patient" fast
CREATE INDEX IF NOT EXISTS appointments_day     ON appointments ((starts_at::date));
CREATE INDEX IF NOT EXISTS appointments_patient ON appointments (patient_id, starts_at);
