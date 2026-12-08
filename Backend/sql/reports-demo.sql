-- Optional: makes the Reports charts look alive by spreading the demo patients over the last 6 months.
-- Only runs on a fresh install (when EVERY patient was added within the same 3 days), so it never rewrites real history.
-- Safe to run again.
UPDATE patients SET created_at = now() - ((id % 7) * interval '29 days') - ((id % 5) * interval '1 day')
WHERE (SELECT max(created_at) - min(created_at) FROM patients) < interval '3 days';
