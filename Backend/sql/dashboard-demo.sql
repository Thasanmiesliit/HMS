-- OPTIONAL demo data for the Dashboard (patient flow chart and bed occupancy). Safe to run again: it only adds
-- hospital stays when there are fewer than 10 in the last 7 days. Needs patients to exist (run patients-demo.sql first).
DO $$
DECLARE
  recent int;
  r record;
  n int := 0;
  wards text[] := ARRAY['ICU','Emergency','Cardiology','Neurology','Pediatrics','Maternity','Emergency','Cardiology','ICU','Neurology'];
BEGIN
  SELECT COUNT(*) INTO recent FROM admissions WHERE admitted_on >= CURRENT_DATE - 6;
  IF recent >= 10 THEN RETURN; END IF;

  -- closed stays spread over the last 7 days (admitted, then discharged a day or two later)
  FOR r IN SELECT id FROM patients WHERE NOT EXISTS (SELECT 1 FROM admissions a WHERE a.patient_id = patients.id) ORDER BY id LIMIT 14 LOOP
    n := n + 1;
    INSERT INTO admissions (patient_id, ward, bed, admitted_on, discharged_on)
    VALUES (r.id, wards[1 + (n % 10)], 'D' || (100 + n), CURRENT_DATE - (n % 6) - 1, CURRENT_DATE - (n % 6) - 1 + (1 + n % 2));
  END LOOP;

  -- a few patients who are in a bed right now
  n := 0;
  FOR r IN SELECT id FROM patients WHERE patient_type = 'outpatient' AND NOT EXISTS (SELECT 1 FROM admissions a WHERE a.patient_id = patients.id AND a.discharged_on IS NULL) ORDER BY id DESC LIMIT 8 LOOP
    n := n + 1;
    INSERT INTO admissions (patient_id, ward, bed, admitted_on) VALUES (r.id, wards[n], 'B' || (10 + n), CURRENT_DATE - (n % 3));
    UPDATE patients SET patient_type = 'inpatient' WHERE id = r.id;
  END LOOP;
END $$;
