-- Reports & Analytics: run ONCE on the hms database. Safe to run again.
-- Remembers every restock, so the Pharmacy report can show a restock log.
CREATE TABLE IF NOT EXISTS restock_log (
  id          SERIAL PRIMARY KEY,
  medicine_id INT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  units       INT NOT NULL CHECK (units > 0),
  batch_expiry DATE NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS restock_log_med ON restock_log (medicine_id, created_at DESC);
