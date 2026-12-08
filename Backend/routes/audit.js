const express = require('express');
const pool = require('../db');
const audit = require('../lib/audit');
const router = express.Router();

// Only administrators may look at, or clear, the audit trail
router.use((req, res, next) => (req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Only administrators can open the audit logs.' })));

const PAGE = 8;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// GET /api/audit?user=<name>&date=YYYY-MM-DD&page=1
router.get('/', async (req, res) => {
  const user = typeof req.query.user === 'string' ? req.query.user.trim().slice(0, 100) : '';
  const date = typeof req.query.date === 'string' && DATE.test(req.query.date) ? req.query.date : '';
  if (req.query.date && !date) return res.status(400).json({ error: 'Date is not valid' });
  const page = Math.max(1, Math.min(100000, parseInt(String(req.query.page ?? '1'), 10) || 1));
  const where = [], p = [];
  if (user) { p.push(user); where.push(`actor_name = $${p.length}`); }
  if (date) { p.push(date); where.push(`at::date = $${p.length}::date`); }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  try {
    const total = Number((await pool.query(`SELECT COUNT(*) FROM audit_log ${w}`, p)).rows[0].count);
    const rows = (await pool.query(
      `SELECT id, to_char(at, 'YYYY-MM-DD"T"HH24:MI:SS') AS at, actor_name AS "user", role, action, record, detail
         FROM audit_log ${w} ORDER BY at DESC, id DESC LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, p)).rows;
    const users = (await pool.query(`SELECT DISTINCT actor_name FROM audit_log WHERE actor_name IS NOT NULL AND actor_kind IS NOT NULL ORDER BY 1`)).rows.map((r) => r.actor_name);
    res.json({ rows, total, page, pages: Math.max(1, Math.ceil(total / PAGE)), per_page: PAGE, users });
  } catch (err) { console.error(err); res.status(500).json({ error: 'Could not load the audit logs.' }); }
});

// DELETE /api/audit?older=2weeks   (or ?all=1). The clean-up itself is written to the log afterwards.
router.delete('/', async (req, res) => {
  const all = req.query.all === '1', older = req.query.older === '2weeks';
  if (all === older) return res.status(400).json({ error: 'Choose what to delete' });
  try {
    const r = all ? await pool.query('DELETE FROM audit_log') : await pool.query(`DELETE FROM audit_log WHERE at < NOW() - INTERVAL '14 days'`);
    await audit(req, 'cleared_audit', null, req.user, all ? `All entries (${r.rowCount})` : `Older than 2 weeks (${r.rowCount})`);
    res.json({ deleted: r.rowCount });
  } catch (err) { console.error(err); res.status(500).json({ error: 'Could not delete the audit logs.' }); }
});
module.exports = router;
