-- Run this ONCE on the hms database (tables + the 3 doctors from the Figma design).
-- Running it again is safe: tables use IF NOT EXISTS and the demo rows only go in when the table is empty.

CREATE TABLE IF NOT EXISTS doctors (
  id               SERIAL PRIMARY KEY,
  name             VARCHAR(100) NOT NULL,
  title            VARCHAR(100) NOT NULL,
  department       VARCHAR(50)  NOT NULL,
  years_experience INT          NOT NULL DEFAULT 0 CHECK (years_experience BETWEEN 0 AND 60),
  status           VARCHAR(20)  NOT NULL DEFAULT 'on_duty' CHECK (status IN ('on_duty', 'in_surgery', 'off_duty')),
  shift_start      TIME         NOT NULL DEFAULT '09:00',
  shift_end        TIME         NOT NULL DEFAULT '13:00',
  created_at       TIMESTAMP    DEFAULT NOW(),
  CHECK (shift_end > shift_start)
);

-- Appointments are built properly in the next module; the table is here so doctor cards can show them.
CREATE TABLE IF NOT EXISTS appointments (
  id         SERIAL PRIMARY KEY,
  patient_id INT         NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  doctor_id  INT         NOT NULL REFERENCES doctors(id)  ON DELETE CASCADE,
  starts_at  TIMESTAMP   NOT NULL,
  status     VARCHAR(20) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('confirmed', 'checked_in', 'scheduled')),
  created_at TIMESTAMP   DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS appointments_doctor_day ON appointments (doctor_id, starts_at);

-- Demo doctors (same as the Figma design)
INSERT INTO doctors (name, title, department, years_experience, status, shift_start, shift_end)
SELECT * FROM (VALUES
  ('Dr. Emily Watson', 'Senior Consultant',        'Cardiology', 12, 'on_duty',    '09:00'::time, '13:00'::time),
  ('Dr. Robert Chen',  'Head of Neurology',        'Neurology',  15, 'on_duty',    '09:00'::time, '13:00'::time),
  ('Dr. John Doe',     'Consultant Pediatrician',  'Pediatrics',  8, 'in_surgery', '09:00'::time, '13:00'::time)
) AS v(name, title, department, years_experience, status, shift_start, shift_end)
WHERE NOT EXISTS (SELECT 1 FROM doctors);

-- Optional demo appointments for TODAY (only added for patients that exist, and only if the table is empty).
INSERT INTO appointments (patient_id, doctor_id, starts_at, status)
SELECT p.id, d.id, CURRENT_DATE + v.t, v.st
FROM (VALUES
  ('Sarah Jenkins',  'Dr. Emily Watson', '09:30'::time, 'confirmed'),
  ('Michael Brown',  'Dr. Robert Chen',  '10:15'::time, 'checked_in'),
  ('Amanda Smith',   'Dr. John Doe',     '11:00'::time, 'scheduled')
) AS v(patient, doctor, t, st)
JOIN patients p ON p.name = v.patient
JOIN doctors  d ON d.name = v.doctor
WHERE NOT EXISTS (SELECT 1 FROM appointments);
