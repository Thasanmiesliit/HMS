-- Audit Logs page: the table gets two more columns (who, in what role; and which record was touched).
-- Safe to run more than once.
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS role   VARCHAR(30);
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS record TEXT;
CREATE INDEX IF NOT EXISTS audit_log_actor_idx ON audit_log (actor_name);
