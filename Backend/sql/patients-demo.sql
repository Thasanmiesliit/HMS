-- OPTIONAL placeholder patients (the 7 from your Figma design) so the list, paging and filters have something to show.
-- Only inserts when the table has fewer than 5 patients. Delete these before your real demo if you like.
DO $$
DECLARE r RECORD; n INTEGER;
BEGIN
  SELECT count(*) INTO n FROM patients;
  IF n >= 5 THEN RETURN; END IF;
  FOR r IN SELECT * FROM (VALUES
    ('Sarah Jenkins',32,'F','O+','+94 77 568 2341','Cardiology','outpatient'),
    ('Michael Brown',45,'M','A+','+94 76 954 2183','Neurology','inpatient'),
    ('Amanda Smith',28,'F','B+','+94 74 582 1308','Pediatrics','outpatient'),
    ('James Carter',39,'M','O-','+94 71 417 9024','Internal Medicine','outpatient'),
    ('Priya Nair',34,'F','AB+','+94 76 663 2750','Cardiology','inpatient'),
    ('Liam Wilson',6,'M','B-','+94 72 298 4416','Pediatrics','outpatient'),
    ('Emma Davis',52,'F','A-','+94 78 735 0192','Neurology','outpatient')
  ) AS t(name, age, gender, blood, phone, dept, ptype) LOOP
    WITH s AS (SELECT nextval('patients_id_seq') AS id)
    INSERT INTO patients (id, patient_code, name, age, gender, blood_group, phone, department, patient_type)
    SELECT id, 'PT-' || (10000 + id), r.name, r.age, r.gender, r.blood, r.phone, r.dept, r.ptype FROM s;
  END LOOP;
  -- the two inpatients need an open stay, too
  INSERT INTO admissions (patient_id, ward, bed, admitted_on)
    SELECT id, department, CASE WHEN name = 'Priya Nair' THEN '4' ELSE '8' END, CURRENT_DATE - 3
    FROM patients WHERE patient_type = 'inpatient' AND NOT EXISTS (SELECT 1 FROM admissions a WHERE a.patient_id = patients.id);
END $$;
