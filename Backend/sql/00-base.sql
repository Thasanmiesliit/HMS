-- STEP 1 of a brand-new install: the one base table every other script builds on.
-- (If your database already has a patients table, skip this file. It does nothing if the table exists.)
CREATE TABLE IF NOT EXISTS patients (
  id           SERIAL PRIMARY KEY,
  patient_code VARCHAR(20)  NOT NULL UNIQUE,
  name         VARCHAR(100) NOT NULL,
  age          INTEGER,
  gender       VARCHAR(10),
  blood_group  VARCHAR(3),
  phone        VARCHAR(20),
  department   VARCHAR(50),
  created_at   TIMESTAMP DEFAULT now()
);
CREATE INDEX IF NOT EXISTS patients_created ON patients (created_at);
