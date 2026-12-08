// Dashboard API: one request that returns every number on the Dashboard page.
// Mounted in server.js as:  app.use('/api/dashboard', require('./routes/dashboard'));
const express = require('express');
const pool = require('../db');
const { fail } = require('../lib/people');
const { WARD_BEDS, DEFAULT_BEDS } = require('../lib/wards');

const router = express.Router();
const rows = async (sql, params = []) => (await pool.query(sql, params)).rows;
const one = async (sql, params = []) => (await rows(sql, params))[0];
const pct = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);
const PENDING = ['scheduled', 'confirmed', 'checked_in', 'in_progress'];

// the last 7 days, oldest first, ending today
const DAYS = `generate_series(CURRENT_DATE - 6, CURRENT_DATE, interval '1 day') AS d`;

async function build() {
  const [today, pt, fin, lab, med, spPt, spAp, spRev, spLab, spMed, flow, wards, list, stock, labReady, urgentOpen] = await Promise.all([
    rows(`SELECT status, COUNT(*)::int AS n FROM appointments WHERE starts_at::date = CURRENT_DATE GROUP BY status`),
    one(`SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE created_at >= date_trunc('month', now()))::int AS this_month,
                COUNT(*) FILTER (WHERE created_at >= date_trunc('month', now()) - interval '1 month' AND created_at < date_trunc('month', now()))::int AS last_month
         FROM patients`),
    one(`SELECT COALESCE(SUM(total), 0)::float8 AS billed,
                COALESCE(SUM(total) FILTER (WHERE created_at::date = CURRENT_DATE), 0)::float8 AS today,
                COALESCE(SUM(total) FILTER (WHERE created_at::date = CURRENT_DATE - 1), 0)::float8 AS yesterday FROM invoices`),
    one(`SELECT COUNT(*) FILTER (WHERE status <> 'completed')::int AS open,
                COUNT(*) FILTER (WHERE status <> 'completed' AND priority = 'urgent')::int AS urgent FROM lab_tests`),
    one(`SELECT COUNT(*) FILTER (WHERE stock < reorder_level)::int AS low FROM medicines`),
    rows(`SELECT (SELECT COUNT(*) FROM patients p WHERE p.created_at < d + interval '1 day')::int AS n FROM ${DAYS} ORDER BY d`),
    rows(`SELECT (SELECT COUNT(*) FROM appointments a WHERE a.starts_at::date = d::date AND a.status <> 'cancelled')::int AS n FROM ${DAYS} ORDER BY d`),
    rows(`SELECT COALESCE((SELECT SUM(total) FROM invoices i WHERE i.created_at::date = d::date), 0)::float8 AS n FROM ${DAYS} ORDER BY d`),
    rows(`SELECT (SELECT COUNT(*) FROM lab_tests l WHERE l.requested_at::date = d::date)::int AS n FROM ${DAYS} ORDER BY d`),
    rows(`SELECT COALESCE((SELECT SUM(quantity) FROM dispenses x WHERE x.created_at::date = d::date), 0)::int AS n FROM ${DAYS} ORDER BY d`),
    rows(`SELECT to_char(d, 'Dy') AS label, to_char(d, 'YYYY-MM-DD') AS day,
                 (SELECT COUNT(*) FROM admissions a WHERE a.admitted_on = d::date)::int AS admissions,
                 (SELECT COUNT(*) FROM admissions a WHERE a.discharged_on = d::date)::int AS discharges
          FROM ${DAYS} ORDER BY d`),
    rows(`SELECT ward, COUNT(*)::int AS n FROM admissions WHERE discharged_on IS NULL GROUP BY ward`),
    rows(`SELECT a.id, a.patient_id, p.name AS patient, d.name AS doctor, d.department, to_char(a.starts_at, 'HH24:MI') AS time, a.status
          FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN doctors d ON d.id = a.doctor_id
          WHERE a.starts_at::date = CURRENT_DATE AND a.status <> 'cancelled'
          ORDER BY (a.status = 'completed'), a.starts_at, a.id LIMIT 3`),
    rows(`SELECT name, strength, stock FROM medicines WHERE stock < reorder_level ORDER BY (stock::float8 / NULLIF(reorder_level, 0)), name LIMIT 3`),
    rows(`SELECT l.id, l.test_name, p.name AS patient FROM lab_tests l JOIN patients p ON p.id = l.patient_id
          WHERE l.status = 'completed' AND l.completed_at > now() - interval '24 hours' ORDER BY l.completed_at DESC LIMIT 2`),
    one(`SELECT COUNT(*)::int AS n FROM lab_tests WHERE status <> 'completed' AND priority = 'urgent'`),
  ]);

  const tc = Object.fromEntries(today.map((r) => [r.status, r.n]));
  const total = Object.values(tc).reduce((s, n) => s + n, 0) - (tc.cancelled || 0);
  const pending = PENDING.reduce((s, k) => s + (tc[k] || 0), 0);
  const completed = tc.completed || 0;

  // beds: the listed wards first, then any other ward that has patients in it
  const inWard = Object.fromEntries(wards.map((w) => [w.ward, w.n]));
  const names = [...Object.keys(WARD_BEDS), ...Object.keys(inWard).filter((w) => !(w in WARD_BEDS))];
  const bedRows = names.map((w) => {
    const beds = WARD_BEDS[w] ?? DEFAULT_BEDS;
    const used = inWard[w] || 0;
    return { ward: w, beds, used, pct: Math.round((used / beds) * 100) };
  });
  const bedsTotal = bedRows.reduce((s, r) => s + r.beds, 0);
  const bedsUsed = bedRows.reduce((s, r) => s + r.used, 0);

  const sumA = flow.reduce((s, r) => s + r.admissions, 0);
  const sumD = flow.reduce((s, r) => s + r.discharges, 0);
  const peak = flow.reduce((b, r) => (r.admissions > b.admissions ? r : b), flow[0]);

  const alerts = [
    ...stock.slice(0, 2).map((m) => ({ kind: 'stock', level: 'danger', title: `Low Stock: ${m.name}${m.strength ? ' ' + m.strength : ''}`, text: `Only ${m.stock} unit${m.stock === 1 ? '' : 's'} remaining in main pharmacy store.`, to: '/pharmacy' })),
    ...(urgentOpen.n > 0 ? [{ kind: 'lab', level: 'danger', title: 'Urgent Lab Requests', text: `${urgentOpen.n} urgent lab request${urgentOpen.n === 1 ? ' is' : 's are'} waiting for a result.`, to: '/emr' }] : []),
    ...labReady.map((l) => ({ kind: 'lab', level: 'warn', title: 'Lab Result Ready', text: `${l.test_name} #${l.id} for Patient ${l.patient} uploaded.`, to: '/emr' })),
  ].slice(0, 3);

  return {
    generated_at: new Date().toISOString(),
    today: { total, pending, completed },
    metrics: {
      patients: { total: pt.total, this_month: pt.this_month, change_pct: pct(pt.this_month, pt.last_month), spark: spPt.map((r) => r.n) },
      appointments: { total, pending, spark: spAp.map((r) => r.n) },
      revenue: { billed: fin.billed, today: fin.today, change_pct: pct(fin.today, fin.yesterday), spark: spRev.map((r) => r.n) },
      lab: { open: lab.open, urgent: lab.urgent, spark: spLab.map((r) => r.n) },
      pharmacy: { low: med.low, spark: spMed.map((r) => r.n) },
    },
    flow: {
      days: flow,
      avg_admissions: Math.round(sumA / 7), avg_discharges: Math.round(sumD / 7),
      peak: sumA > 0 ? { label: peak.label, admissions: peak.admissions } : null,
      net: sumA - sumD,
    },
    beds: { total: bedsTotal, used: bedsUsed, pct: bedsTotal ? Math.round((bedsUsed / bedsTotal) * 100) : 0, wards: bedRows },
    appointments: list,
    alerts,
  };
}

router.get('/', async (req, res) => {
  try { res.json(await build()); } catch (err) { fail(res, err); }
});

module.exports = router;
