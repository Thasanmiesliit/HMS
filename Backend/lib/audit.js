// Writes one line to the audit_log table. It must never break the request it belongs to.
const pool = require('../db');

const ROLE_LABEL = { admin: 'Administrator', doctor: 'Doctor', nurse: 'Nurse', attendant: 'Attendant', staff: 'Staff' };

async function audit(req, action, detail, actor, record) {
  try {
    const a = actor || req.user || {};
    await pool.query(
      'INSERT INTO audit_log (actor_kind, actor_id, actor_name, role, action, detail, record, ip) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
      [a.kind || null, a.id || null, a.name || null, a.role ? (ROLE_LABEL[a.role] || 'Staff') : null, action,
        detail ? String(detail).slice(0, 500) : null, record ? String(record).slice(0, 300) : null, String(req.ip || '').slice(0, 64)]
    );
  } catch (err) {
    console.error('audit failed:', err.message);
  }
}
module.exports = audit;
