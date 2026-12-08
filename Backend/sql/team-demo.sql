-- OPTIONAL placeholder data so the new tabs are not empty (Figma shows no staff, so these are made up).
-- Only runs when there are no staff yet. Attendance is for TODAY; leave dates are relative to today.

INSERT INTO staff (kind, name, title, department, years_experience, status, shift_start, shift_end, phone, email, avatar)
SELECT * FROM (VALUES
  ('nurse',     'Maria Fernando',  'Head Nurse',          'Cardiology',        14, 'on_duty',  '08:00'::time, '16:00'::time, '+94 77 123 4501', 'maria.fernando@abchospital.test',  'green'),
  ('nurse',     'Kasun Perera',    'Staff Nurse',         'Neurology',          6, 'on_duty',  '08:00'::time, '16:00'::time, '+94 77 123 4502', 'kasun.perera@abchospital.test',    'blue'),
  ('nurse',     'Anita Sharma',    'Pediatric Nurse',     'Pediatrics',         9, 'on_duty',  '09:00'::time, '17:00'::time, '+94 77 123 4503', 'anita.sharma@abchospital.test',    'orange'),
  ('nurse',     'Lucy Hamilton',   'Staff Nurse',         'Internal Medicine',  3, 'off_duty', '16:00'::time, '23:00'::time, '+94 77 123 4504', 'lucy.hamilton@abchospital.test',   'purple'),
  ('attendant', 'Sunil Jayasinghe','Ward Attendant',      'Internal Medicine',  5, 'on_duty',  '08:00'::time, '16:00'::time, '+94 77 123 4505', 'sunil.j@abchospital.test',         'blue'),
  ('attendant', 'Ravi Kumar',      'Patient Transporter', 'Cardiology',         2, 'on_duty',  '09:00'::time, '17:00'::time, '+94 77 123 4506', 'ravi.kumar@abchospital.test',      'green'),
  ('staff',     'Nadia Rahman',    'Receptionist',        'Pediatrics',         4, 'on_duty',  '08:30'::time, '16:30'::time, '+94 77 123 4507', 'nadia.rahman@abchospital.test',    'orange'),
  ('staff',     'Tom Bennett',     'Pharmacy Assistant',  'Gastroenterology',   7, 'on_duty',  '09:00'::time, '17:00'::time, '+94 77 123 4508', 'tom.bennett@abchospital.test',     'purple')
) AS v(kind, name, title, department, years_experience, status, shift_start, shift_end, phone, email, avatar)
WHERE NOT EXISTS (SELECT 1 FROM staff);

-- Today's attendance for some of the team (only if nothing is recorded for today)
INSERT INTO attendance (person_kind, person_id, day, check_in, check_out, absent)
SELECT * FROM (
  (SELECT 'doctor', d.id, CURRENT_DATE, '08:52'::time, NULL::time, FALSE FROM doctors d ORDER BY d.id LIMIT 1)
  UNION ALL (SELECT 'doctor', d.id, CURRENT_DATE, '09:24'::time, NULL, FALSE FROM doctors d ORDER BY d.id OFFSET 1 LIMIT 1)
  UNION ALL SELECT 'staff', s.id, CURRENT_DATE, '07:55'::time, NULL, FALSE FROM staff s WHERE s.name = 'Maria Fernando'
  UNION ALL SELECT 'staff', s.id, CURRENT_DATE, '08:03'::time, '12:30'::time, FALSE FROM staff s WHERE s.name = 'Kasun Perera'
  UNION ALL SELECT 'staff', s.id, CURRENT_DATE, NULL, NULL, TRUE FROM staff s WHERE s.name = 'Ravi Kumar'
) t(person_kind, person_id, day, check_in, check_out, absent)
WHERE NOT EXISTS (SELECT 1 FROM attendance WHERE day = CURRENT_DATE);

-- A few leave requests
INSERT INTO leave_requests (person_kind, person_id, leave_type, from_date, to_date, reason, status, decided_at)
SELECT * FROM (
  SELECT 'staff', s.id, 'annual', CURRENT_DATE + 7,  CURRENT_DATE + 11, 'Family wedding out of town', 'pending', NULL::timestamp FROM staff s WHERE s.name = 'Anita Sharma'
  UNION ALL (SELECT 'doctor', d.id, 'sick',   CURRENT_DATE - 1, CURRENT_DATE + 1,  'Flu, advised rest by GP', 'approved', NOW() FROM doctors d ORDER BY d.id OFFSET 2 LIMIT 1)
  UNION ALL SELECT 'staff', s.id, 'casual',  CURRENT_DATE + 3,  CURRENT_DATE + 3,  'Bank and paperwork errands', 'pending', NULL FROM staff s WHERE s.name = 'Tom Bennett'
  UNION ALL SELECT 'staff', s.id, 'annual',  CURRENT_DATE - 20, CURRENT_DATE - 16, 'Holiday', 'rejected', NOW() FROM staff s WHERE s.name = 'Sunil Jayasinghe'
) t(person_kind, person_id, leave_type, from_date, to_date, reason, status, decided_at)
WHERE NOT EXISTS (SELECT 1 FROM leave_requests);
