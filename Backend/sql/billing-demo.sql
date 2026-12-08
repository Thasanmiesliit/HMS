-- Optional: the two invoices from the Figma design. Only inserts when there are no invoices yet.
-- Needs the Figma demo patients (patients-demo.sql).
DO $$
DECLARE sarah INT; michael INT; cbc INT;
BEGIN
  IF EXISTS (SELECT 1 FROM invoices) THEN RETURN; END IF;
  SELECT id INTO sarah   FROM patients WHERE name = 'Sarah Jenkins'  LIMIT 1;
  SELECT id INTO michael FROM patients WHERE name = 'Michael Brown' LIMIT 1;
  IF sarah IS NULL OR michael IS NULL THEN RETURN; END IF;

  INSERT INTO invoices (id, patient_id, total, created_at) VALUES (8820, sarah, 83000, TIMESTAMP '2026-10-12 10:30');
  INSERT INTO invoice_items (invoice_id, kind, detail, amount) VALUES
    (8820, 'consultation', '1 visit', 45000),
    (8820, 'laboratory', 'Complete Blood Count (CBC)', 38000);
  INSERT INTO payments (invoice_id, amount, paid_on, method) VALUES (8820, 83000, DATE '2026-10-12', 'card');

  INSERT INTO invoices (id, patient_id, total, created_at) VALUES (8822, michael, 62000, TIMESTAMP '2026-10-13 09:15');
  INSERT INTO invoice_items (invoice_id, kind, detail, amount) VALUES
    (8822, 'consultation', '1 visit', 35000),
    (8822, 'pharmacy', 'Medicines dispensed', 27000);

  -- the CBC in the EMR demo belongs to the first invoice, so it can't be billed again
  UPDATE lab_tests SET invoice_id = 8820 WHERE patient_id = sarah AND test_name LIKE 'Complete Blood Count%' AND invoice_id IS NULL;
  PERFORM setval('invoice_no_seq', 8822);
END $$;
