-- Run this ONCE on the hms database (after patients.sql, doctors.sql and appointments.sql).
-- Adds the medical records (EMR) and laboratory tests tables. Safe to run again.

CREATE TABLE IF NOT EXISTS emr_records (
  id           SERIAL PRIMARY KEY,
  patient_id   INT  NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  doctor_id    INT  REFERENCES doctors(id) ON DELETE SET NULL,
  diagnosis    TEXT NOT NULL CHECK (char_length(diagnosis) BETWEEN 3 AND 2000),
  prescription TEXT CHECK (prescription IS NULL OR char_length(prescription) <= 2000),
  recorded_on  DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at   TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS emr_patient ON emr_records (patient_id, recorded_on DESC);

CREATE TABLE IF NOT EXISTS lab_tests (
  id           SERIAL PRIMARY KEY,
  patient_id   INT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  test_name    VARCHAR(80) NOT NULL,
  priority     VARCHAR(10) NOT NULL DEFAULT 'routine' CHECK (priority IN ('routine', 'urgent')),
  notes        VARCHAR(300),
  status       VARCHAR(20) NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'sample_collected', 'completed')),
  requested_at TIMESTAMP NOT NULL DEFAULT NOW(),
  sample_type  VARCHAR(20),
  collected_by VARCHAR(60),
  collected_at TIMESTAMP,
  results      JSONB,            -- [{ "name": "Hemoglobin", "value": 13.9, "unit": "g/dL" }, ...]
  remarks      VARCHAR(300),
  completed_at TIMESTAMP,
  CHECK (
    (status = 'requested'        AND collected_at IS NULL     AND results IS NULL) OR
    (status = 'sample_collected' AND collected_at IS NOT NULL AND results IS NULL) OR
    (status = 'completed'        AND collected_at IS NOT NULL AND results IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS lab_status  ON lab_tests (status, requested_at DESC);
CREATE INDEX IF NOT EXISTS lab_patient ON lab_tests (patient_id);
