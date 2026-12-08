// Billing API: invoices, charges that can still be billed, and payments.
// Mounted in server.js as:  app.use('/api/billing', require('./routes/billing'));
const express = require('express');
const pool = require('../db');
const { parseId: rawId, validDate, fail } = require('../lib/people');
const { CONSULTATION_FEE, ADMISSION_PER_DAY, labPrice } = require('../lib/rates');

// ids must fit a Postgres integer, otherwise treat them as "not found"
const parseId = (raw) => { const n = rawId(raw); return n !== null && n <= 2147483647 ? n : null; };

const router = express.Router();
const KINDS = ['consultation', 'laboratory', 'pharmacy', 'admission'];
const PAGE = 6;
const MAX_AMOUNT = 10000000;

const money = (v) => {
  const s = String(v ?? '').trim();
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 && n <= MAX_AMOUNT ? Math.round(n * 100) / 100 : null;
};
const round2 = (n) => Math.round(n * 100) / 100;

const SELECT = `
  SELECT i.id, 'INV-' || i.id AS code, i.patient_id, p.name AS patient_name, p.patient_code,
         i.total::float8 AS total,
         COALESCE((SELECT SUM(y.amount) FROM payments y WHERE y.invoice_id = i.id), 0)::float8 AS paid,
         to_char(i.created_at, 'YYYY-MM-DD') AS created_on,
         COALESCE((SELECT json_agg(json_build_object('kind', t.kind, 'detail', t.detail, 'amount', t.amount::float8) ORDER BY t.id)
                   FROM invoice_items t WHERE t.invoice_id = i.id), '[]'::json) AS items,
         COALESCE((SELECT json_agg(json_build_object('id', y.id, 'amount', y.amount::float8, 'date', to_char(y.paid_on, 'YYYY-MM-DD'), 'method', y.method) ORDER BY y.paid_on, y.id)
                   FROM payments y WHERE y.invoice_id = i.id), '[]'::json) AS payments
  FROM invoices i JOIN patients p ON p.id = i.patient_id`;

const shape = (r) => {
  const balance = round2(r.total - r.paid);
  return { ...r, balance, status: balance <= 0 ? 'paid' : 'pending' };
};
const one = async (db, id) => {
  const r = await db.query(`${SELECT} WHERE i.id = $1`, [id]);
  return r.rows[0] ? shape(r.rows[0]) : null;
};

router.get('/', async (req, res) => {
  try {
    const status = String(req.query.status ?? '');
    if (status && !['paid', 'pending'].includes(status)) return res.status(400).json({ error: 'Status is not valid' });
    const page = Math.max(Number.parseInt(String(req.query.page ?? '1'), 10) || 1, 1);
    const all = (await pool.query(`${SELECT} ORDER BY i.id DESC`)).rows.map(shape);
    const billed = round2(all.reduce((s, i) => s + i.total, 0));
    const collected = round2(all.reduce((s, i) => s + i.paid, 0));
    const paidInv = all.filter((i) => i.status === 'paid');
    const pendInv = all.filter((i) => i.status === 'pending');
    const stats = {
      count: all.length, paid_count: paidInv.length, pending_count: pendInv.length,
      billed, collected, outstanding: round2(billed - collected),
      percent: billed > 0 ? Math.round((collected / billed) * 100) : 0,
    };
    const q = String(req.query.q ?? '').trim().toLowerCase().slice(0, 60);   // from the top-bar search
    const byStatus = status ? all.filter((i) => i.status === status) : all;
    const list = q ? byStatus.filter((i) => `${i.code} ${i.patient_name} ${i.patient_code}`.toLowerCase().includes(q)) : byStatus;
    const pages = Math.max(Math.ceil(list.length / PAGE), 1);
    const cur = Math.min(page, pages);
    res.json({ items: list.slice((cur - 1) * PAGE, cur * PAGE), total: list.length, page: cur, pages, stats });
  } catch (err) { fail(res, err); }
});

// What can still be billed for one patient (only records nobody has billed yet)
router.get('/charges/:patientId', async (req, res) => {
  const id = parseId(req.params.patientId);
  if (id === null) return res.status(404).json({ error: 'Patient not found' });
  try {
    const p = await pool.query('SELECT id, name FROM patients WHERE id = $1', [id]);
    if (!p.rowCount) return res.status(404).json({ error: 'Patient not found' });
    const [appts, labs, rx, stays, open] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int AS n FROM appointments WHERE patient_id = $1 AND status = 'completed' AND invoice_id IS NULL`, [id]),
      pool.query(`SELECT test_name FROM lab_tests WHERE patient_id = $1 AND status = 'completed' AND invoice_id IS NULL ORDER BY id`, [id]),
      pool.query(`SELECT d.quantity, d.total::float8 AS total, m.name, m.strength FROM dispenses d JOIN medicines m ON m.id = d.medicine_id
                  WHERE d.patient_id = $1 AND d.invoice_id IS NULL ORDER BY d.id`, [id]),
      pool.query(`SELECT ward, GREATEST(discharged_on - admitted_on, 1)::int AS days FROM admissions
                  WHERE patient_id = $1 AND discharged_on IS NOT NULL AND invoice_id IS NULL ORDER BY id`, [id]),
      pool.query('SELECT 1 FROM admissions WHERE patient_id = $1 AND discharged_on IS NULL', [id]),
    ]);
    const n = appts.rows[0].n;
    const days = stays.rows.reduce((s, r) => s + r.days, 0);
    const charges = {
      consultation: { count: n, amount: round2(n * CONSULTATION_FEE), detail: n ? `${n} completed visit${n === 1 ? '' : 's'}` : '', note: n ? 'From the appointment' : 'No completed appointment to bill' },
      laboratory: { count: labs.rowCount, amount: round2(labs.rows.reduce((s, r) => s + labPrice(r.test_name), 0)), detail: labs.rows.map((r) => r.test_name).join(', '), note: labs.rowCount ? 'From lab tests' : 'No finished lab test to bill' },
      pharmacy: { count: rx.rowCount, amount: round2(rx.rows.reduce((s, r) => s + r.total, 0)), detail: rx.rows.map((r) => `${r.name} ${r.strength} ×${r.quantity}`).join(', '), note: rx.rowCount ? 'From dispensed medicines' : 'No dispensed medicine to bill' },
      admission: { count: stays.rowCount, amount: round2(days * ADMISSION_PER_DAY), detail: stays.rows.map((r) => `${r.ward}, ${r.days} day${r.days === 1 ? '' : 's'}`).join('; '),
                   note: stays.rowCount ? 'From admission days' : open.rowCount ? 'Still admitted — bill after discharge' : 'No finished hospital stay to bill' },
    };
    res.json({ patient: p.rows[0], charges });
  } catch (err) { fail(res, err); }
});

router.get('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Invoice not found' });
  try {
    const inv = await one(pool, id);
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });
    res.json(inv);
  } catch (err) { fail(res, err); }
});

// Generate a bill from the charges the person ticked (amounts may be adjusted)
router.post('/', async (req, res) => {
  const patientId = parseId(req.body?.patient_id);
  const list = req.body?.charges;
  if (patientId === null) return res.status(400).json({ error: 'Choose a patient' });
  if (!Array.isArray(list) || list.length === 0) return res.status(400).json({ error: 'Tick at least one charge' });
  if (list.length > KINDS.length) return res.status(400).json({ error: 'Too many charges' });
  const picked = [];
  for (const c of list) {
    const kind = String(c?.kind ?? '');
    if (!KINDS.includes(kind) || picked.some((x) => x.kind === kind)) return res.status(400).json({ error: 'Charges are not valid' });
    const amount = money(c.amount);
    if (amount === null) return res.status(400).json({ error: `Enter a valid amount for ${kind} (more than 0, up to 2 decimals)` });
    picked.push({ kind, amount });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // one person at a time per patient, so the same record can't land on two bills
    await client.query('SELECT pg_advisory_xact_lock(7001, $1)', [patientId]);
    const pat = await client.query('SELECT id FROM patients WHERE id = $1', [patientId]);
    if (!pat.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Patient not found' }); }

    const SRC = {
      consultation: { table: 'appointments', where: `status = 'completed'`, detail: `COUNT(*) || ' visit' || CASE WHEN COUNT(*) = 1 THEN '' ELSE 's' END` },
      laboratory: { table: 'lab_tests', where: `status = 'completed'`, detail: `string_agg(test_name, ', ' ORDER BY id)` },
      pharmacy: { table: 'dispenses', where: 'TRUE', detail: `'Medicines dispensed'` },
      admission: { table: 'admissions', where: 'discharged_on IS NOT NULL', detail: `string_agg(ward, ', ' ORDER BY id)` },
    };
    const details = {};
    for (const c of picked) {
      const s = SRC[c.kind];
      const r = await client.query(`SELECT ${s.detail} AS detail, COUNT(*)::int AS n FROM ${s.table} WHERE patient_id = $1 AND invoice_id IS NULL AND ${s.where}`, [patientId]);
      if (!r.rows[0].n) { await client.query('ROLLBACK'); return res.status(409).json({ error: `There is nothing left to bill under ${c.kind}. Reload and try again.` }); }
      details[c.kind] = String(r.rows[0].detail).slice(0, 300);
    }
    const total = round2(picked.reduce((s, c) => s + c.amount, 0));
    if (total > MAX_AMOUNT) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'The bill total is too large' }); }
    const inv = await client.query('INSERT INTO invoices (patient_id, total) VALUES ($1, $2) RETURNING id', [patientId, total]);
    const id = inv.rows[0].id;
    for (const c of picked) {
      await client.query('INSERT INTO invoice_items (invoice_id, kind, detail, amount) VALUES ($1, $2, $3, $4)', [id, c.kind, details[c.kind], c.amount]);
      const s = SRC[c.kind];
      await client.query(`UPDATE ${s.table} SET invoice_id = $2 ${c.kind === 'pharmacy' ? ', billed = TRUE' : ''} WHERE patient_id = $1 AND invoice_id IS NULL AND ${s.where}`, [patientId, id]);
    }
    await client.query('COMMIT');
    res.status(201).json(await one(pool, id));
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    fail(res, err);
  } finally {
    client.release();
  }
});

// Record a payment (full or partial)
router.post('/:id/pay', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Invoice not found' });
  const amount = money(req.body?.amount);
  const date = String(req.body?.date ?? '');
  const method = String(req.body?.method ?? '');
  if (amount === null) return res.status(400).json({ error: 'Enter the amount received (more than 0, up to 2 decimals)' });
  if (!validDate(date)) return res.status(400).json({ error: 'Payment date is not valid' });
  if (!['cash', 'card'].includes(method)) return res.status(400).json({ error: 'Choose Cash or Card' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const lock = await client.query(`SELECT total::float8 AS total, created_at::date::text AS created FROM invoices WHERE id = $1 FOR UPDATE`, [id]);
    if (!lock.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Invoice not found' }); }
    const { total, created } = lock.rows[0];
    const paid = (await client.query('SELECT COALESCE(SUM(amount), 0)::float8 AS s FROM payments WHERE invoice_id = $1', [id])).rows[0].s;
    const balance = round2(total - paid);
    if (balance <= 0) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This invoice is already paid in full' }); }
    if (amount > balance) { await client.query('ROLLBACK'); return res.status(400).json({ error: `The amount is more than the balance (Rs. ${balance.toFixed(2)})` }); }
    const chk = await client.query('SELECT $1::date > CURRENT_DATE AS future, $1::date < $2::date AS before', [date, created]);
    if (chk.rows[0].future) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Payment date can’t be in the future' }); }
    if (chk.rows[0].before) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Payment date can’t be before the invoice date' }); }
    await client.query('INSERT INTO payments (invoice_id, amount, paid_on, method) VALUES ($1, $2, $3, $4)', [id, amount, date, method]);
    await client.query('COMMIT');
    res.json(await one(pool, id));
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    fail(res, err);
  } finally {
    client.release();
  }
});

module.exports = router;
