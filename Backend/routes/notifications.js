// Notification bell: alerts built live from the database, only the kinds the signed-in role is allowed to see.
// Mounted in server.js as:  app.use('/api/notifications', require('./routes/notifications'));
const express = require('express');
const pool = require('../db');
const { READ } = require('../lib/access');
const { fail } = require('../lib/people');

const router = express.Router();
const rows = async (sql, params = []) => (await pool.query(sql, params)).rows;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const LEVEL_ORDER = { danger: 0, warn: 1, info: 2 };

router.get('/', async (req, res) => {
  try {
    const role = req.user.role;
    const can = (mod) => READ[mod].includes(role);
    const out = [];

    if (can('pharmacy')) {
      const low = await rows(`SELECT id, name, strength, stock, reorder_level, (expiry_date < CURRENT_DATE) AS expired
                              FROM medicines WHERE stock < reorder_level OR (expiry_date < CURRENT_DATE AND stock > 0)
                              ORDER BY (stock::float8 / NULLIF(reorder_level, 0)), name LIMIT 6`);
      for (const m of low) {
        const nm = `${m.name}${m.strength ? ' ' + m.strength : ''}`;
        if (m.stock < m.reorder_level) out.push({ id: `stock:${m.id}:${m.stock}`, kind: 'stock', level: 'danger', title: `Low stock: ${nm}`, text: `Only ${plural(m.stock, 'unit', 'units')} left (reorder level ${m.reorder_level}).`, to: '/pharmacy' });
        if (m.expired) out.push({ id: `expired:${m.id}`, kind: 'stock', level: 'danger', title: `Expired stock: ${nm}`, text: `${plural(m.stock, 'unit', 'units')} on the shelf are past their expiry date.`, to: '/pharmacy' });
      }
    }

    if (can('lab')) {
      const urgent = await rows(`SELECT l.id, l.test_name, l.status, p.name AS patient FROM lab_tests l JOIN patients p ON p.id = l.patient_id
                                 WHERE l.status <> 'completed' AND l.priority = 'urgent' ORDER BY l.requested_at, l.id LIMIT 5`);
      for (const t of urgent) out.push({ id: `urgent-lab:${t.id}:${t.status}`, kind: 'lab', level: 'danger', title: `Urgent lab request: ${t.test_name}`, text: `For ${t.patient}. ${t.status === 'requested' ? 'Waiting for sample collection.' : 'Sample collected, waiting for the result.'}`, to: '/emr' });
      const ready = await rows(`SELECT l.id, l.test_name, p.name AS patient FROM lab_tests l JOIN patients p ON p.id = l.patient_id
                                WHERE l.status = 'completed' AND l.completed_at > now() - interval '24 hours' ORDER BY l.completed_at DESC LIMIT 3`);
      for (const t of ready) out.push({ id: `lab-ready:${t.id}`, kind: 'lab', level: 'info', title: `Lab result ready: ${t.test_name}`, text: `Result for ${t.patient} was entered in the last 24 hours.`, to: '/emr' });
    }

    if (can('billing')) {
      const b = (await rows(`SELECT COUNT(*)::int AS n, COALESCE(SUM(bal), 0)::float8 AS amount FROM
                             (SELECT i.total - COALESCE((SELECT SUM(y.amount) FROM payments y WHERE y.invoice_id = i.id), 0) AS bal FROM invoices i) x WHERE bal > 0`))[0];
      if (b.n > 0) out.push({ id: `unpaid:${b.n}:${Math.round(b.amount)}`, kind: 'billing', level: 'warn', title: `${plural(b.n, 'invoice', 'invoices')} waiting for payment`, text: `Rs. ${b.amount.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} still to be collected.`, to: '/billing' });
    }

    if (role === 'admin') {
      const lv = (await rows(`SELECT COUNT(*)::int AS n FROM leave_requests WHERE status = 'pending'`))[0].n;
      if (lv > 0) out.push({ id: `leave:${lv}`, kind: 'leave', level: 'warn', title: `${plural(lv, 'leave request', 'leave requests')} to review`, text: 'Open Doctors & Staff → Leave to approve or reject.', to: '/doctors' });
    }

    // everyone: how the day looks
    const ap = (await rows(`SELECT COUNT(*) FILTER (WHERE status IN ('scheduled','confirmed','checked_in','in_progress'))::int AS pending,
                                   MIN(to_char(starts_at, 'HH24:MI')) FILTER (WHERE status IN ('scheduled','confirmed','checked_in') AND starts_at >= now()) AS next
                            FROM appointments WHERE starts_at::date = CURRENT_DATE`))[0];
    if (ap.pending > 0) out.push({ id: `today:${ap.pending}`, kind: 'appointment', level: 'info', title: `${plural(ap.pending, 'appointment', 'appointments')} still to go today`, text: ap.next ? `Next one is at ${ap.next}.` : 'Check the schedule for the rest of the day.', to: '/appointments' });

    out.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
    res.json({ generated_at: new Date().toISOString(), items: out });
  } catch (e) { fail(res, e); }
});

module.exports = router;
