-- OPTIONAL: sample activity so the Audit Logs page has something to show. Run it once (running again adds more rows).
INSERT INTO audit_log (at, actor_kind, actor_name, role, action, record, ip)
SELECT NOW() - (n * INTERVAL '37 minutes') - INTERVAL '5 minutes', v.kind, v.name, v.role, v.action, v.record, '::1'
FROM generate_series(0, 29) AS n
JOIN LATERAL (
  SELECT * FROM (VALUES
    ('staff','Kasun Perera','Staff','disposed_stock','Amoxicillin 500mg · 14 units'),
    ('staff','Ruwan Fernando','Staff','entered_lab_result','Lipid Profile · Michael Brown'),
    ('staff','Nimali Silva','Staff','booked_appointment','Amanda Smith · 11:00 AM'),
    ('admin','Dr. Robert Chen','Administrator','viewed_patient_record','Sarah Jenkins (#PT-10482)'),
    ('staff','Dilani Rathnayake','Staff','recorded_payment','Invoice #8820 · Rs. 83,000.00'),
    ('doctor','Dr. Emily Watson','Doctor','saved_emr','Sarah Jenkins (#PT-10482)'),
    ('staff','Linda Brooks','Nurse','collected_sample','Blood Glucose Fasting · Amanda Smith'),
    ('admin','Dr. Robert Chen','Administrator','login',NULL)
  ) AS t(kind,name,role,action,record) OFFSET (n % 8) LIMIT 1
) v ON true;
