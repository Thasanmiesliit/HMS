-- Optional: the three medicines from the Figma design. Only inserts when the table is empty.
INSERT INTO medicines (name, strength, category, stock, unit_price, expiry_date)
SELECT * FROM (VALUES
  ('Paracetamol',  '500mg', 'Analgesic',      1200, 33.23::numeric,  DATE '2027-12-31'),
  ('Amoxicillin',  '500mg', 'Antibiotic',       14, 166.15::numeric, DATE '2026-04-30'),
  ('Lisinopril',   '10mg',  'Cardiovascular',  450, 116.30::numeric, DATE '2028-08-31')
) AS v(name, strength, category, stock, unit_price, expiry_date)
WHERE NOT EXISTS (SELECT 1 FROM medicines);
