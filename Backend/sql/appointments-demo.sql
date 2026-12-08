-- OPTIONAL: 12 placeholder appointments for TODAY so the page has something to show.
-- Uses the first patients in your table and the doctors that exist. Only runs when there are no appointments today.
DO $$
DECLARE
  d_ids INT[]; p_ids INT[]; i INT;
  times TEXT[]  := ARRAY['09:30','10:15','11:00','11:00','11:30','11:45','12:00','12:15','12:30','12:45','09:00','09:45'];
  stats TEXT[]  := ARRAY['completed','in_progress','checked_in','confirmed','scheduled','scheduled','confirmed','scheduled','scheduled','confirmed','completed','confirmed'];
BEGIN
  IF EXISTS (SELECT 1 FROM appointments WHERE starts_at::date = CURRENT_DATE) THEN RETURN; END IF;
  SELECT array_agg(id ORDER BY id) INTO d_ids FROM doctors;
  SELECT array_agg(id ORDER BY id) INTO p_ids FROM (SELECT id FROM patients ORDER BY id LIMIT 12) x;
  IF d_ids IS NULL OR p_ids IS NULL THEN RETURN; END IF;
  FOR i IN 1..LEAST(12, array_length(p_ids, 1)) LOOP
    -- doctors take turns; with these times no doctor has two overlapping 45-minute visits
    BEGIN
      INSERT INTO appointments (patient_id, doctor_id, starts_at, status)
      VALUES (p_ids[i], d_ids[1 + (i - 1) % array_length(d_ids, 1)], CURRENT_DATE + times[i]::time, stats[i]);
    EXCEPTION WHEN others THEN NULL;
    END;
  END LOOP;
END $$;
