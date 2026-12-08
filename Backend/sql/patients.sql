-- Patients update: run once. Safe to run again (it skips what already exists).

-- 1. Outpatient / inpatient flag
ALTER TABLE patients ADD COLUMN IF NOT EXISTS patient_type VARCHAR(12) NOT NULL DEFAULT 'outpatient';
DO $$ BEGIN
  ALTER TABLE patients ADD CONSTRAINT patients_type_chk CHECK (patient_type IN ('outpatient', 'inpatient'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Older rows may say "Male"/"Female"; the new form stores M / F
UPDATE patients SET gender = 'M' WHERE gender = 'Male';
UPDATE patients SET gender = 'F' WHERE gender = 'Female';

-- 3. Hospital stays (Admit / Discharge)
CREATE TABLE IF NOT EXISTS admissions (
  id            SERIAL PRIMARY KEY,
  patient_id    INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  ward          VARCHAR(50) NOT NULL,
  bed           VARCHAR(10) NOT NULL,
  admitted_on   DATE NOT NULL,
  discharged_on DATE,
  created_at    TIMESTAMP DEFAULT now(),
  CHECK (discharged_on IS NULL OR discharged_on >= admitted_on)
);
-- a patient can only have ONE open stay at a time
CREATE UNIQUE INDEX IF NOT EXISTS admissions_one_open ON admissions (patient_id) WHERE discharged_on IS NULL;

-- 4. Uploaded files (the file itself lives in Backend/uploads, this row describes it)
CREATE TABLE IF NOT EXISTS documents (
  id            SERIAL PRIMARY KEY,
  patient_id    INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  doc_type      VARCHAR(30) NOT NULL,
  title         VARCHAR(100) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name   VARCHAR(80) NOT NULL UNIQUE,
  mime          VARCHAR(60) NOT NULL,
  size_bytes    INTEGER NOT NULL,
  created_at    TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS documents_patient ON documents (patient_id);
CREATE INDEX IF NOT EXISTS patients_created ON patients (created_at);
