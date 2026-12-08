-- Run this ONCE on the hms database (after doctors.sql and patients.sql).
-- Adds: phone/email/avatar/password to doctors, the staff table (nurses, attendants, other staff),
-- attendance records and leave requests. Safe to run again.

ALTER TABLE doctors
  ADD COLUMN IF NOT EXISTS phone         VARCHAR(20),
  ADD COLUMN IF NOT EXISTS email         VARCHAR(120),
  ADD COLUMN IF NOT EXISTS avatar        VARCHAR(10),
  ADD COLUMN IF NOT EXISTS password_hash TEXT;

CREATE TABLE IF NOT EXISTS staff (
  id               SERIAL PRIMARY KEY,
  kind             VARCHAR(10)  NOT NULL CHECK (kind IN ('nurse', 'attendant', 'staff')),
  name             VARCHAR(100) NOT NULL,
  title            VARCHAR(100) NOT NULL,
  department       VARCHAR(50)  NOT NULL,
  years_experience INT          NOT NULL DEFAULT 0 CHECK (years_experience BETWEEN 0 AND 60),
  status           VARCHAR(10)  NOT NULL DEFAULT 'on_duty' CHECK (status IN ('on_duty', 'off_duty')),
  shift_start      TIME         NOT NULL DEFAULT '09:00',
  shift_end        TIME         NOT NULL DEFAULT '17:00',
  phone            VARCHAR(20),
  email            VARCHAR(120),
  avatar           VARCHAR(10),
  password_hash    TEXT,
  created_at       TIMESTAMP    DEFAULT NOW(),
  CHECK (shift_end > shift_start)
);

-- One row per person per day. person_kind is 'doctor' or 'staff' (so one table covers both).
CREATE TABLE IF NOT EXISTS attendance (
  id          SERIAL PRIMARY KEY,
  person_kind VARCHAR(10) NOT NULL CHECK (person_kind IN ('doctor', 'staff')),
  person_id   INT         NOT NULL,
  day         DATE        NOT NULL,
  check_in    TIME,
  check_out   TIME,
  absent      BOOLEAN     NOT NULL DEFAULT FALSE,
  UNIQUE (person_kind, person_id, day),
  CHECK (check_out IS NULL OR (check_in IS NOT NULL AND check_out > check_in)),
  CHECK (NOT absent OR (check_in IS NULL AND check_out IS NULL))
);

CREATE TABLE IF NOT EXISTS leave_requests (
  id          SERIAL PRIMARY KEY,
  person_kind VARCHAR(10)  NOT NULL CHECK (person_kind IN ('doctor', 'staff')),
  person_id   INT          NOT NULL,
  leave_type  VARCHAR(10)  NOT NULL CHECK (leave_type IN ('annual', 'sick', 'casual', 'other')),
  from_date   DATE         NOT NULL,
  to_date     DATE         NOT NULL,
  reason      VARCHAR(300) NOT NULL,
  status      VARCHAR(10)  NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  created_at  TIMESTAMP    DEFAULT NOW(),
  decided_at  TIMESTAMP,
  CHECK (to_date >= from_date)
);
CREATE INDEX IF NOT EXISTS leave_person ON leave_requests (person_kind, person_id);
CREATE INDEX IF NOT EXISTS leave_dates  ON leave_requests (from_date, to_date);
