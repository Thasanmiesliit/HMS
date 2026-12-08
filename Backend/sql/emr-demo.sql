-- OPTIONAL placeholder data (from the Figma screens) so EMR & Laboratory is not empty.
-- Needs the Figma demo patients (patients-demo.sql) and doctors. Only runs when there are no lab tests yet.

INSERT INTO lab_tests (patient_id, test_name, priority, status, requested_at, sample_type, collected_by, collected_at, results, remarks, completed_at)
SELECT p.id, v.test_name, 'routine', v.status, v.req, v.sample, v.by, v.col, v.res::jsonb, v.rem, v.done
FROM (VALUES
  ('Sarah Jenkins', 'Complete Blood Count (CBC)', 'completed', now() - interval '3 hours', 'Blood', 'Maria Fernando', now() - interval '2 hours 40 minutes',
     '[{"name":"White blood cells","value":7.2,"unit":"K/µL"},{"name":"Red blood cells","value":4.8,"unit":"M/µL"},{"name":"Hemoglobin","value":13.9,"unit":"g/dL"},{"name":"Platelets","value":250,"unit":"K/µL"}]',
     'Results reviewed. No further action needed.', now() - interval '2 hours'),
  ('Michael Brown', 'Lipid Profile', 'sample_collected', now() - interval '2 hours', 'Blood', 'Kasun Perera', now() - interval '1 hour 30 minutes', NULL, NULL, NULL::timestamp),
  ('Amanda Smith', 'Blood Glucose Fasting', 'requested', now() - interval '30 minutes', NULL, NULL, NULL::timestamp, NULL, NULL, NULL::timestamp)
) AS v(pname, test_name, status, req, sample, by, col, res, rem, done)
JOIN patients p ON p.name = v.pname
WHERE NOT EXISTS (SELECT 1 FROM lab_tests);

-- Sarah Jenkins' treatment history (Figma "Treatment History"): three past records with Dr. Emily Watson
INSERT INTO emr_records (patient_id, doctor_id, diagnosis, prescription, recorded_on)
SELECT p.id, d.id, v.dx, v.rx, CURRENT_DATE - v.ago
FROM (VALUES
  ('Mild hypertension and chest discomfort', 'Lisinopril 10mg daily. Follow-up in 2 weeks.', 42),
  ('Follow-up visit', NULL, 73),
  ('ECG recorded', NULL, 143)
) AS v(dx, rx, ago)
JOIN patients p ON p.name = 'Sarah Jenkins'
LEFT JOIN doctors d ON d.name = 'Dr. Emily Watson'
WHERE NOT EXISTS (SELECT 1 FROM emr_records);
