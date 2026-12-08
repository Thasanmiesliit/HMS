-- Run this ONCE on the hms database (after patients.sql and emr.sql).
-- Adds the Pharmacy Inventory tables. Safe to run again.

CREATE TABLE IF NOT EXISTS medicines (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  strength      VARCHAR(30)  NOT NULL DEFAULT '',
  category      VARCHAR(30)  NOT NULL,
  stock         INT NOT NULL DEFAULT 0 CHECK (stock BETWEEN 0 AND 10000000),
  unit_price    NUMERIC(10,2) NOT NULL CHECK (unit_price >= 0),
  expiry_date   DATE NOT NULL,                 -- always the LAST day of the expiry month
  reorder_level INT NOT NULL DEFAULT 50 CHECK (reorder_level >= 0),
  created_at    TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS medicines_unique ON medicines (LOWER(name), LOWER(strength));

-- "Urgent Reorder": an order sent to a supplier. Stock only changes when the order arrives (Restock).
CREATE TABLE IF NOT EXISTS pharmacy_orders (
  id          SERIAL PRIMARY KEY,
  medicine_id INT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  quantity    INT NOT NULL CHECK (quantity BETWEEN 1 AND 1000000),
  supplier    VARCHAR(100) NOT NULL,
  note        VARCHAR(300),
  est_cost    NUMERIC(12,2) NOT NULL,
  status      VARCHAR(10) NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'received')),
  created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS disposals (
  id          SERIAL PRIMARY KEY,
  medicine_id INT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  units       INT NOT NULL CHECK (units >= 1),
  reason      VARCHAR(20) NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

-- "Process Prescription": medicine given to a patient. billed = false means Billing has not picked it up yet.
CREATE TABLE IF NOT EXISTS dispenses (
  id          SERIAL PRIMARY KEY,
  patient_id  INT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  medicine_id INT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  quantity    INT NOT NULL CHECK (quantity >= 1),
  unit_price  NUMERIC(10,2) NOT NULL,
  total       NUMERIC(12,2) NOT NULL,
  billed      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS dispenses_patient ON dispenses (patient_id, billed);
