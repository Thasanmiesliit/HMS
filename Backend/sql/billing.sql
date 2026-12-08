-- Billing & Payments: run ONCE on the hms database.
-- Run it AFTER patients.sql, appointments.sql, emr.sql and pharmacy.sql. Safe to run again.

-- Invoice numbers start at INV-8820
CREATE SEQUENCE IF NOT EXISTS invoice_no_seq START 8820;

CREATE TABLE IF NOT EXISTS invoices (
  id         INT PRIMARY KEY DEFAULT nextval('invoice_no_seq'),
  patient_id INT NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,   -- money records are never deleted with a patient
  total      NUMERIC(12,2) NOT NULL CHECK (total > 0),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS invoices_patient ON invoices (patient_id);

CREATE TABLE IF NOT EXISTS invoice_items (
  id         SERIAL PRIMARY KEY,
  invoice_id INT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  kind       VARCHAR(12) NOT NULL CHECK (kind IN ('consultation', 'laboratory', 'pharmacy', 'admission')),
  detail     VARCHAR(300) NOT NULL DEFAULT '',
  amount     NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  UNIQUE (invoice_id, kind)
);

CREATE TABLE IF NOT EXISTS payments (
  id         SERIAL PRIMARY KEY,
  invoice_id INT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  amount     NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  paid_on    DATE NOT NULL,
  method     VARCHAR(4) NOT NULL CHECK (method IN ('cash', 'card')),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS payments_invoice ON payments (invoice_id);

-- Every chargeable record remembers which invoice billed it, so nothing is billed twice
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS invoice_id INT REFERENCES invoices(id) ON DELETE SET NULL;
ALTER TABLE lab_tests    ADD COLUMN IF NOT EXISTS invoice_id INT REFERENCES invoices(id) ON DELETE SET NULL;
ALTER TABLE dispenses    ADD COLUMN IF NOT EXISTS invoice_id INT REFERENCES invoices(id) ON DELETE SET NULL;
ALTER TABLE admissions   ADD COLUMN IF NOT EXISTS invoice_id INT REFERENCES invoices(id) ON DELETE SET NULL;
