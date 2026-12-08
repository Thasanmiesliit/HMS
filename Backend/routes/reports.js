// Reports API: live numbers for the six report cards, and the full detail of each report (used for the PDFs).
// Mounted in server.js as:  app.use('/api/reports', require('./routes/reports'));
const express = require('express');
const pool = require('../db');
const { fail } = require('../lib/people');

const router = express.Router();
const GRACE = 15; // same "late" rule as the Attendance tab
const rows = async (sql, params = []) => (await pool.query(sql, params)).rows;
const one = async (sql, params = []) => (await rows(sql, params))[0];
const money = (n) => 'Rs. ' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const int = (n) => Number(n || 0).toLocaleString('en-US');
const pct = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);
const D = (col) => `to_char(${col}, 'DD/MM/YYYY')`;
const DT = (col) => `to_char(${col}, 'DD/MM/YYYY HH24:MI')`;

const PEOPLE = `
  SELECT 'doctor' AS kind, id, name, title AS position, department, 'Doctor' AS role, shift_start FROM doctors
  UNION ALL
  SELECT 'staff', id, name, title, department, initcap(kind), shift_start FROM staff`;

// today's attendance status per team member (same rules as the Attendance tab)
async function teamToday() {
  const list = await rows(
    `SELECT p.name, p.role, p.department, to_char(a.check_in, 'HH24:MI') AS check_in, to_char(a.check_out, 'HH24:MI') AS check_out,
            COALESCE(a.absent, FALSE) AS absent,
            (a.check_in IS NOT NULL AND a.check_in > p.shift_start + make_interval(mins => ${GRACE})) AS late,
            EXISTS (SELECT 1 FROM leave_requests l WHERE l.person_kind = p.kind AND l.person_id = p.id AND l.status = 'approved' AND CURRENT_DATE BETWEEN l.from_date AND l.to_date) AS on_leave
     FROM (${PEOPLE}) p LEFT JOIN attendance a ON a.person_kind = p.kind AND a.person_id = p.id AND a.day = CURRENT_DATE
     ORDER BY p.name`);
  return list.map((r) => ({ ...r, status: r.absent ? 'absent' : r.check_in ? (r.late ? 'late' : 'present') : r.on_leave ? 'on_leave' : 'not_marked' }));
}
const STATUS_LABEL = { present: 'Present', late: 'Late', absent: 'Absent', on_leave: 'On leave', not_marked: 'Not marked' };

// ---------------------------------------------------------------- live numbers for the cards
async function summary() {
  const [pt, months, fin, spark, med, slices, appt, lab, team] = await Promise.all([
    one(`SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE created_at >= date_trunc('month', now()))::int AS this_month,
                COUNT(*) FILTER (WHERE created_at >= date_trunc('month', now()) - interval '1 month' AND created_at < date_trunc('month', now()))::int AS last_month
         FROM patients`),
    rows(`SELECT to_char(m, 'Mon') AS label, (SELECT COUNT(*) FROM patients p WHERE date_trunc('month', p.created_at) = m)::int AS n
          FROM generate_series(date_trunc('month', now()) - interval '6 months', date_trunc('month', now()), interval '1 month') m ORDER BY m`),
    one(`SELECT COALESCE(SUM(total), 0)::float8 AS billed, COUNT(*)::int AS invoices,
                COALESCE(SUM(total) FILTER (WHERE created_at::date = CURRENT_DATE), 0)::float8 AS today,
                COALESCE(SUM(total) FILTER (WHERE created_at::date = CURRENT_DATE - 1), 0)::float8 AS yesterday FROM invoices`),
    rows(`SELECT to_char(m, 'Mon') AS label,
                 (COALESCE((SELECT SUM(total) FROM invoices WHERE created_at < m + interval '1 month'), 0))::float8 AS cumulative
          FROM generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m ORDER BY m`),
    one(`SELECT COUNT(*)::int AS tracked, COUNT(*) FILTER (WHERE stock < reorder_level)::int AS low, COALESCE(SUM(stock), 0)::int AS units FROM medicines`),
    rows(`SELECT name, strength, stock, (stock < reorder_level) AS low FROM medicines ORDER BY stock DESC, name`),
    rows(`SELECT status, COUNT(*)::int AS n FROM appointments WHERE starts_at::date = CURRENT_DATE GROUP BY status`),
    rows(`SELECT status, COUNT(*)::int AS n FROM lab_tests GROUP BY status`),
    teamToday(),
  ]);
  const ac = Object.fromEntries(appt.map((r) => [r.status, r.n]));
  const lc = Object.fromEntries(lab.map((r) => [r.status, r.n]));
  const tc = { present: 0, late: 0, absent: 0, on_leave: 0, not_marked: 0 };
  team.forEach((t) => { tc[t.status] += 1; });
  const colors = slices.slice(0, 4);
  const rest = slices.slice(4).reduce((s, r) => s + r.stock, 0);
  return {
    patients: { total: pt.total, this_month: pt.this_month, last_month: pt.last_month, change_pct: pct(pt.this_month, pt.last_month), months },
    financial: { billed: fin.billed, invoices: fin.invoices, today: fin.today, yesterday: fin.yesterday, change_pct: pct(fin.today, fin.yesterday), spark },
    pharmacy: { tracked: med.tracked, low: med.low, units: med.units,
      slices: [...colors.map((r) => ({ name: r.name, strength: r.strength, stock: r.stock, low: r.low })), ...(rest > 0 ? [{ name: 'Others', strength: '', stock: rest, low: false }] : [])] },
    appointments: { total: (ac.completed || 0) + (ac.in_progress || 0) + (ac.checked_in || 0) + (ac.confirmed || 0) + (ac.scheduled || 0),
      completed: ac.completed || 0, in_progress: ac.in_progress || 0, checked_in: ac.checked_in || 0, upcoming: (ac.confirmed || 0) + (ac.scheduled || 0), cancelled: ac.cancelled || 0 },
    laboratory: { total: (lc.requested || 0) + (lc.sample_collected || 0) + (lc.completed || 0), requested: lc.requested || 0, sample_collected: lc.sample_collected || 0, completed: lc.completed || 0 },
    staff: { total: team.length, counts: tc, dots: team.map((t) => ({ name: t.name, status: t.status })) },
  };
}

// ---------------------------------------------------------------- full reports
const table = (title, columns, data, note) => ({ title, columns, rows: data, note: note || null });
const kv = (title, pairs) => ({ ...table(title, ['Measure', 'Value'], pairs.map(([a, b]) => [a, String(b)])), kind: 'kpi' });   // kind 'kpi' = shown as summary tiles in the PDF

const BUILDERS = {
  async patients() {
    const [s, byMonth, visits, gender, age, blood, dept] = await Promise.all([
      one(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE patient_type = 'inpatient')::int AS inp, COUNT(*) FILTER (WHERE patient_type = 'outpatient')::int AS outp,
                  COUNT(*) FILTER (WHERE created_at >= date_trunc('month', now()))::int AS tm,
                  COUNT(*) FILTER (WHERE created_at >= date_trunc('month', now()) - interval '1 month' AND created_at < date_trunc('month', now()))::int AS lm FROM patients`),
      rows(`SELECT to_char(m, 'Mon YYYY') AS label,
                   (SELECT COUNT(*) FROM patients p WHERE date_trunc('month', p.created_at) = m)::int AS reg,
                   (SELECT COUNT(*) FROM admissions a WHERE date_trunc('month', a.admitted_on) = m)::int AS adm,
                   (SELECT COUNT(*) FROM admissions a WHERE date_trunc('month', a.discharged_on) = m)::int AS dis
            FROM generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m ORDER BY m`),
      rows(`SELECT to_char(m, 'Mon YYYY') AS label,
                   (SELECT COUNT(*) FROM appointments a WHERE date_trunc('month', a.starts_at) = m AND a.status = 'completed')::int AS done,
                   (SELECT COUNT(*) FROM appointments a WHERE date_trunc('month', a.starts_at) = m AND a.status <> 'cancelled')::int AS booked
            FROM generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m ORDER BY m`),
      rows(`SELECT COALESCE(gender, 'Not recorded') AS k, COUNT(*)::int AS n FROM patients GROUP BY 1 ORDER BY n DESC`),
      rows(`SELECT CASE WHEN age IS NULL THEN 'Not recorded' WHEN age < 18 THEN '0–17' WHEN age < 35 THEN '18–34' WHEN age < 50 THEN '35–49' WHEN age < 65 THEN '50–64' ELSE '65+' END AS k, COUNT(*)::int AS n
            FROM patients GROUP BY 1 ORDER BY 1`),
      rows(`SELECT COALESCE(blood_group, 'Not recorded') AS k, COUNT(*)::int AS n FROM patients GROUP BY 1 ORDER BY n DESC, 1`),
      rows(`SELECT COALESCE(department, 'Not recorded') AS k, COUNT(*)::int AS n FROM patients GROUP BY 1 ORDER BY n DESC, 1`),
    ]);
    const g = (r) => (r.k === 'M' ? 'Male' : r.k === 'F' ? 'Female' : r.k);
    return { title: 'Patient Statistics Report', sections: [
      kv('Summary', [['Total patients', int(s.total)], ['Inpatients (currently admitted)', int(s.inp)], ['Outpatients', int(s.outp)], ['Registered this month', int(s.tm)], ['Registered last month', int(s.lm)]]),
      table('Monthly admissions (last 12 months)', ['Month', 'New patients', 'Hospital admissions', 'Discharges'], byMonth.map((r) => [r.label, int(r.reg), int(r.adm), int(r.dis)])),
      table('Outpatient visits (last 6 months)', ['Month', 'Appointments booked', 'Visits completed'], visits.map((r) => [r.label, int(r.booked), int(r.done)]), 'Booked excludes cancelled appointments.'),
      table('Demographics · gender', ['Gender', 'Patients'], gender.map((r) => [g(r), int(r.n)])),
      table('Demographics · age group', ['Age group', 'Patients'], age.map((r) => [r.k, int(r.n)])),
      table('Demographics · blood group', ['Blood group', 'Patients'], blood.map((r) => [r.k, int(r.n)])),
      table('Patients by department', ['Department', 'Patients'], dept.map((r) => [r.k, int(r.n)])),
    ] };
  },

  async financial() {
    const [s, byKind, byMonth, byMethod, open] = await Promise.all([
      one(`SELECT COUNT(*)::int AS n, COALESCE(SUM(total), 0)::float8 AS billed,
                  COALESCE((SELECT SUM(amount) FROM payments), 0)::float8 AS collected FROM invoices`),
      rows(`SELECT kind, COUNT(*)::int AS n, SUM(amount)::float8 AS amount FROM invoice_items GROUP BY kind ORDER BY amount DESC`),
      rows(`SELECT to_char(m, 'Mon YYYY') AS label,
                   COALESCE((SELECT SUM(total) FROM invoices i WHERE date_trunc('month', i.created_at) = m), 0)::float8 AS billed,
                   COALESCE((SELECT SUM(amount) FROM payments y WHERE date_trunc('month', y.paid_on) = m), 0)::float8 AS collected
            FROM generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m ORDER BY m`),
      rows(`SELECT method, COUNT(*)::int AS n, SUM(amount)::float8 AS amount FROM payments GROUP BY method ORDER BY method`),
      rows(`SELECT 'INV-' || i.id AS code, p.name, ${D('i.created_at')} AS day, i.total::float8 AS total,
                   (i.total - COALESCE((SELECT SUM(amount) FROM payments y WHERE y.invoice_id = i.id), 0))::float8 AS balance
            FROM invoices i JOIN patients p ON p.id = i.patient_id
            WHERE i.total > COALESCE((SELECT SUM(amount) FROM payments y WHERE y.invoice_id = i.id), 0) ORDER BY i.id DESC LIMIT 25`),
    ]);
    const label = { consultation: 'Consultation', laboratory: 'Laboratory', pharmacy: 'Pharmacy', admission: 'Admission' };
    return { title: 'Financial Revenue Report', sections: [
      kv('Summary', [['Invoices issued', int(s.n)], ['Total billed', money(s.billed)], ['Collected so far', money(s.collected)], ['Outstanding', money(s.billed - s.collected)],
        ['Collection rate', s.billed > 0 ? `${Math.round((s.collected / s.billed) * 100)}%` : '—']]),
      table('Revenue by category', ['Category', 'Invoice lines', 'Amount billed'], byKind.map((r) => [label[r.kind], int(r.n), money(r.amount)])),
      table('Revenue by month (last 6 months)', ['Month', 'Billed', 'Collected'], byMonth.map((r) => [r.label, money(r.billed), money(r.collected)])),
      table('Payments by method', ['Method', 'Payments', 'Amount'], byMethod.map((r) => [r.method === 'card' ? 'Card' : 'Cash', int(r.n), money(r.amount)])),
      table('Outstanding invoices', ['Invoice', 'Patient', 'Date', 'Total', 'Balance due'], open.map((r) => [r.code, r.name, r.day, money(r.total), money(r.balance)]), open.length === 25 ? 'Showing the 25 newest.' : null),
    ] };
  },

  async pharmacy() {
    const hasLog = !!(await one(`SELECT to_regclass('restock_log') AS t`)).t;
    const [s, stock, use, exp, log, disp] = await Promise.all([
      one(`SELECT COUNT(*)::int AS n, COUNT(*) FILTER (WHERE stock < reorder_level)::int AS low, COUNT(*) FILTER (WHERE expiry_date < CURRENT_DATE AND stock > 0)::int AS expired,
                  COALESCE(SUM(stock), 0)::int AS units, COALESCE(SUM(stock * unit_price), 0)::float8 AS value FROM medicines`),
      rows(`SELECT name || ' ' || strength AS med, category, stock, unit_price::float8 AS price, (stock * unit_price)::float8 AS value, to_char(expiry_date, 'MM/YYYY') AS exp,
                   CASE WHEN expiry_date < CURRENT_DATE THEN 'Expired' WHEN stock < reorder_level THEN 'Low stock' ELSE 'OK' END AS status
            FROM medicines ORDER BY name`),
      rows(`SELECT m.name || ' ' || m.strength AS med, COALESCE(SUM(d.quantity), 0)::int AS units
            FROM medicines m LEFT JOIN dispenses d ON d.medicine_id = m.id AND d.created_at >= now() - interval '30 days' GROUP BY m.id ORDER BY units DESC, m.name`),
      rows(`SELECT name || ' ' || strength AS med, to_char(expiry_date, 'DD/MM/YYYY') AS exp, stock,
                   CASE WHEN expiry_date < CURRENT_DATE THEN 'Expired' ELSE 'Expires within 90 days' END AS status
            FROM medicines WHERE expiry_date <= CURRENT_DATE + 90 AND stock > 0 ORDER BY expiry_date`),
      rows(`${hasLog ? `SELECT r.created_at AS at, ${DT('r.created_at')} AS day, m.name || ' ' || m.strength AS med, 'Restocked' AS what, r.units, 'Batch expiry ' || to_char(r.batch_expiry, 'MM/YYYY') AS info
                       FROM restock_log r JOIN medicines m ON m.id = r.medicine_id UNION ALL ` : ''}
            SELECT o.created_at, ${DT('o.created_at')}, m.name || ' ' || m.strength, CASE o.status WHEN 'sent' THEN 'Order sent' ELSE 'Order received' END, o.quantity, 'Supplier: ' || o.supplier
            FROM pharmacy_orders o JOIN medicines m ON m.id = o.medicine_id ORDER BY 1 DESC LIMIT 25`),
      rows(`SELECT ${DT('x.created_at')} AS day, m.name || ' ' || m.strength AS med, x.units, x.reason FROM disposals x JOIN medicines m ON m.id = x.medicine_id ORDER BY x.created_at DESC LIMIT 25`),
    ]);
    return { title: 'Pharmacy Stock Report', sections: [
      kv('Summary', [['Medicines tracked', int(s.n)], ['Total units in stock', int(s.units)], ['Stock value', money(s.value)], ['Low stock', int(s.low)], ['Expired (still in stock)', int(s.expired)]]),
      table('Stock levels', ['Medicine', 'Category', 'Units', 'Unit price', 'Stock value', 'Expiry', 'Status'], stock.map((r) => [r.med, r.category, int(r.stock), money(r.price), money(r.value), r.exp, r.status])),
      table('Consumption rate (last 30 days)', ['Medicine', 'Units dispensed', 'Average per day'], use.map((r) => [r.med, int(r.units), (r.units / 30).toFixed(1)])),
      table('Expiry alerts', ['Medicine', 'Expiry date', 'Units', 'Alert'], exp.map((r) => [r.med, r.exp, int(r.stock), r.status]), exp.length ? null : 'Nothing is expired or close to expiring.'),
      table('Restock & order log', ['When', 'Medicine', 'Event', 'Units', 'Details'], log.map((r) => [r.day, r.med, r.what, int(r.units), r.info]), hasLog ? 'Showing the 25 newest.' : 'Restocks are only logged once reports.sql has been run; orders are always logged.'),
      table('Disposals', ['When', 'Medicine', 'Units', 'Reason'], disp.map((r) => [r.day, r.med, int(r.units), r.reason])),
    ] };
  },

  async appointments() {
    const [today, perDay, cancels, all] = await Promise.all([
      rows(`SELECT status, COUNT(*)::int AS n FROM appointments WHERE starts_at::date = CURRENT_DATE GROUP BY status`),
      rows(`SELECT to_char(d, 'DD/MM/YYYY') AS day, (SELECT COUNT(*) FROM appointments a WHERE a.starts_at::date = d::date)::int AS booked,
                   (SELECT COUNT(*) FROM appointments a WHERE a.starts_at::date = d::date AND a.status = 'completed')::int AS done,
                   (SELECT COUNT(*) FROM appointments a WHERE a.starts_at::date = d::date AND a.status = 'cancelled')::int AS cancelled
            FROM generate_series(CURRENT_DATE - 13, CURRENT_DATE, interval '1 day') d ORDER BY d DESC`),
      rows(`SELECT ${DT('a.starts_at')} AS at, p.name AS patient, d.name AS doctor FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN doctors d ON d.id = a.doctor_id
            WHERE a.status = 'cancelled' AND a.starts_at >= now() - interval '30 days' ORDER BY a.starts_at DESC LIMIT 25`),
      rows(`SELECT status, COUNT(*)::int AS n, COUNT(*) FILTER (WHERE starts_at >= date_trunc('month', now()))::int AS tm FROM appointments GROUP BY status`),
    ]);
    const t = Object.fromEntries(today.map((r) => [r.status, r.n]));
    const names = { scheduled: 'Scheduled', confirmed: 'Confirmed', checked_in: 'Checked-in', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled' };
    const order = Object.keys(names);
    return { title: 'Appointment Report', sections: [
      kv('Today', [['Appointments today (not cancelled)', int(order.filter((k) => k !== 'cancelled').reduce((s, k) => s + (t[k] || 0), 0))], ...order.map((k) => [names[k], int(t[k] || 0)])]),
      table('Bookings (last 14 days)', ['Day', 'Booked', 'Completed', 'Cancelled'], perDay.map((r) => [r.day, int(r.booked), int(r.done), int(r.cancelled)])),
      table('Cancellations (last 30 days)', ['Appointment time', 'Patient', 'Doctor'], cancels.map((r) => [r.at, r.patient, r.doctor]), cancels.length === 25 ? 'Showing the 25 newest.' : null),
      table('Status summary', ['Status', 'All time', 'This month'], order.map((k) => { const r = all.find((x) => x.status === k); return [names[k], int(r?.n), int(r?.tm)]; })),
    ] };
  },

  async laboratory() {
    const [st, byTest, req, col, res] = await Promise.all([
      rows(`SELECT status, priority, COUNT(*)::int AS n FROM lab_tests GROUP BY status, priority`),
      rows(`SELECT test_name, COUNT(*)::int AS n, COUNT(*) FILTER (WHERE status = 'completed')::int AS done FROM lab_tests GROUP BY test_name ORDER BY n DESC, test_name`),
      rows(`SELECT 'LAB-' || t.id AS code, t.test_name, p.name, initcap(t.priority) AS priority, ${DT('t.requested_at')} AS at, t.status FROM lab_tests t JOIN patients p ON p.id = t.patient_id ORDER BY t.id DESC LIMIT 25`),
      rows(`SELECT 'LAB-' || t.id AS code, t.test_name, p.name, t.sample_type, t.collected_by, ${DT('t.collected_at')} AS at FROM lab_tests t JOIN patients p ON p.id = t.patient_id WHERE t.collected_at IS NOT NULL ORDER BY t.collected_at DESC LIMIT 25`),
      rows(`SELECT 'LAB-' || t.id AS code, t.test_name, p.name, ${DT('t.completed_at')} AS at,
                   (SELECT string_agg((e->>'name') || ' ' || (e->>'value') || ' ' || COALESCE(e->>'unit', ''), '; ') FROM jsonb_array_elements(t.results) e) AS vals
            FROM lab_tests t JOIN patients p ON p.id = t.patient_id WHERE t.status = 'completed' ORDER BY t.completed_at DESC LIMIT 25`),
    ]);
    const c = (s) => st.filter((r) => r.status === s).reduce((a, r) => a + r.n, 0);
    const urgent = st.filter((r) => r.priority === 'urgent').reduce((a, r) => a + r.n, 0);
    const label = { requested: 'Requested', sample_collected: 'Sample collected', completed: 'Completed' };
    return { title: 'Laboratory Report', sections: [
      kv('Summary', [['Lab tests in total', int(c('requested') + c('sample_collected') + c('completed'))], ['Requested (waiting for a sample)', int(c('requested'))], ['Sample collected (waiting for a result)', int(c('sample_collected'))], ['Completed', int(c('completed'))], ['Urgent requests', int(urgent)]]),
      table('Tests by type', ['Test', 'Requested in total', 'Completed'], byTest.map((r) => [r.test_name, int(r.n), int(r.done)])),
      table('Test requests', ['Ref', 'Test', 'Patient', 'Priority', 'Requested', 'Status'], req.map((r) => [r.code, r.test_name, r.name, r.priority, r.at, label[r.status]]), req.length === 25 ? 'Showing the 25 newest.' : null),
      table('Sample collection', ['Ref', 'Test', 'Patient', 'Sample', 'Collected by', 'Collected'], col.map((r) => [r.code, r.test_name, r.name, r.sample_type, r.collected_by, r.at]), col.length === 25 ? 'Showing the 25 newest.' : null),
      table('Results', ['Ref', 'Test', 'Patient', 'Reported', 'Values'], res.map((r) => [r.code, r.test_name, r.name, r.at, r.vals || '—']), res.length === 25 ? 'Showing the 25 newest.' : null),
    ] };
  },

  async staff() {
    const [team, leave, dept] = await Promise.all([
      teamToday(),
      rows(`SELECT p.name, l.leave_type, ${D('l.from_date')} AS f, ${D('l.to_date')} AS t, initcap(l.status) AS status
            FROM leave_requests l JOIN (${PEOPLE}) p ON p.kind = l.person_kind AND p.id = l.person_id ORDER BY l.from_date DESC, l.id DESC LIMIT 25`),
      rows(`SELECT department, COUNT(*) FILTER (WHERE role = 'Doctor')::int AS docs, COUNT(*) FILTER (WHERE role <> 'Doctor')::int AS others FROM (${PEOPLE}) p GROUP BY department ORDER BY department`),
    ]);
    const tc = { present: 0, late: 0, absent: 0, on_leave: 0, not_marked: 0 };
    team.forEach((t) => { tc[t.status] += 1; });
    const roles = {};
    team.forEach((t) => { roles[t.role] = (roles[t.role] || 0) + 1; });
    return { title: 'Staff Report', sections: [
      kv('Summary', [['Team members', int(team.length)], ...Object.entries(roles).map(([k, v]) => [`${k}s`, int(v)]),
        ['Present today', int(tc.present)], ['Late today', int(tc.late)], ['Absent today', int(tc.absent)], ['On leave today', int(tc.on_leave)], ['Not marked yet', int(tc.not_marked)]]),
      table('Attendance today', ['Name', 'Role', 'Department', 'Status', 'Check-in', 'Check-out'], team.map((t) => [t.name, t.role, t.department, STATUS_LABEL[t.status], t.check_in || '—', t.check_out || '—'])),
      table('Leave records', ['Name', 'Type', 'From', 'To', 'Status'], leave.map((r) => [r.name, r.leave_type, r.f, r.t, r.status]), leave.length === 25 ? 'Showing the 25 newest.' : null),
      table('Departments', ['Department', 'Doctors', 'Nurses & staff'], dept.map((r) => [r.department, int(r.docs), int(r.others)])),
    ] };
  },
};

router.get('/summary', async (_req, res) => {
  try { res.json(await summary()); } catch (err) { fail(res, err); }
});

// every report, in the order of the page (used by "Export Reports PDF")
router.get('/all', async (_req, res) => {
  try {
    const generated_at = (await one(`SELECT to_char(now(), 'DD/MM/YYYY HH24:MI') AS t`)).t;
    const reports = [];
    for (const key of Object.keys(BUILDERS)) reports.push({ key, generated_at, ...(await BUILDERS[key]()) });
    res.json({ generated_at, reports });
  } catch (err) { fail(res, err); }
});

router.get('/:key', async (req, res) => {
  const build = Object.prototype.hasOwnProperty.call(BUILDERS, req.params.key) ? BUILDERS[req.params.key] : null;
  if (!build) return res.status(404).json({ error: 'Report not found' });
  try {
    const generated_at = (await one(`SELECT to_char(now(), 'DD/MM/YYYY HH24:MI') AS t`)).t;
    res.json({ key: req.params.key, generated_at, ...(await build()) });
  } catch (err) { fail(res, err); }
});

module.exports = router;
