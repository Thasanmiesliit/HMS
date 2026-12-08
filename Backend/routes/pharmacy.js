// Pharmacy inventory: medicines, restock, urgent reorder, dispose, and dispensing a prescription.
// Mounted in server.js as:  app.use('/api/pharmacy', require('./routes/pharmacy'));
const express = require('express');
const pool = require('../db');
const { parseId, fail } = require('../lib/people');

const router = express.Router();
const CATEGORIES = ['Analgesic', 'Antibiotic', 'Cardiovascular', 'Antidiabetic', 'Antihistamine', 'Gastrointestinal', 'Respiratory', 'Vitamin', 'Other'];
const REASONS = ['Expired', 'Damaged', 'Contaminated', 'Other'];
const PAGE = 6;
const MAX_STOCK = 10000000;

const SELECT = `
  SELECT m.id, m.name, m.strength, m.category, m.stock, m.unit_price::float8 AS unit_price, m.reorder_level,
         to_char(m.expiry_date, 'YYYY-MM') AS expiry,
         (m.expiry_date < CURRENT_DATE) AS expired,
         (m.stock < m.reorder_level) AS low,
         COALESCE((SELECT SUM(o.quantity) FROM pharmacy_orders o WHERE o.medicine_id = m.id AND o.status = 'sent'), 0)::int AS on_order
  FROM medicines m`;
const one = async (db, id) => (await db.query(`${SELECT} WHERE m.id = $1`, [id])).rows[0];

// whole numbers only, within a range
const whole = (v, min, max) => {
  if (typeof v === 'string' ? !/^\d{1,9}$/.test(v.trim()) : !Number.isInteger(v)) return null;
  const n = Number(v);
  return n >= min && n <= max ? n : null;
};
// "2028-08" -> a real month that has not already ended
const parseMonth = (v) => {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(v ?? ''));
  if (!m) return null;
  const y = Number(m[1]);
  if (y < 2000 || y > 2100) return null;
  return `${m[1]}-${m[2]}`;
};
const price = (v) => {
  const s = String(v ?? '').trim();
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(s)) return null;
  return Number(s);
};

// Runs fn inside a transaction with the medicine row locked, so two people can't oversell the same stock.
async function withMedicine(id, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const lock = await client.query('SELECT id FROM medicines WHERE id = $1 FOR UPDATE', [id]);
    if (!lock.rowCount) { await client.query('ROLLBACK'); return { status: 404, error: 'Medicine not found' }; }
    const out = await fn(client);
    if (out && out.error) { await client.query('ROLLBACK'); return out; }
    await client.query('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
const send = (res, out, okStatus = 200) => (out.error ? res.status(out.status).json({ error: out.error }) : res.status(okStatus).json(out.body));

router.get('/', async (req, res) => {
  try {
    const category = String(req.query.category ?? '');
    if (category && !CATEGORIES.includes(category)) return res.status(400).json({ error: 'Category is not valid' });
    const page = Math.max(Number.parseInt(String(req.query.page ?? '1'), 10) || 1, 1);

    const all = (await pool.query(`${SELECT} ORDER BY m.id`)).rows;
    const stats = {
      medicines: all.length,
      total_units: all.reduce((s, m) => s + m.stock, 0),
      stock_value: Math.round(all.reduce((s, m) => s + m.stock * m.unit_price, 0) * 100) / 100,
      low: all.filter((m) => m.low).length,
      expired: all.filter((m) => m.expired && m.stock > 0).length,
      breakdown: all.map((m) => m.stock),
      max_stock: Math.max(0, ...all.map((m) => m.stock)),
      max_name: (all.slice().sort((a, b) => b.stock - a.stock)[0] || {}).name || null,
    };
    // the one that needs attention most: expired stock first, then the emptiest shelf
    const needs = all.filter((m) => (m.expired && m.stock > 0) || m.low)
      .sort((a, b) => Number(b.expired && b.stock > 0) - Number(a.expired && a.stock > 0) || a.stock - b.stock);
    const attention = needs.length ? { medicine: needs[0], more: needs.length - 1 } : null;
    const categories = [...new Set(all.map((m) => m.category))].sort();

    const q = String(req.query.q ?? '').trim().toLowerCase().slice(0, 60);   // from the top-bar search
    const byCat = category ? all.filter((m) => m.category === category) : all;
    const filtered = q ? byCat.filter((m) => `${m.name} ${m.strength} ${m.category}`.toLowerCase().includes(q)) : byCat;
    const pages = Math.max(Math.ceil(filtered.length / PAGE), 1);
    const cur = Math.min(page, pages);
    res.json({ items: filtered.slice((cur - 1) * PAGE, cur * PAGE), total: filtered.length, page: cur, pages, stats, attention, categories, all_categories: CATEGORIES, reasons: REASONS });
  } catch (err) {
    console.error(err);
    fail(res, err);
  }
});

// Medicines that can be dispensed (in stock and not expired) for the prescription window
router.get('/available', async (_req, res) => {
  try {
    res.json((await pool.query(`${SELECT} WHERE m.stock > 0 AND m.expiry_date >= CURRENT_DATE ORDER BY m.name, m.strength`)).rows);
  } catch (err) { fail(res, err); }
});

// The patient's latest prescription text from the EMR (used by "Process Prescription")
router.get('/rx/:patientId', async (req, res) => {
  const id = parseId(req.params.patientId);
  if (id === null) return res.status(404).json({ error: 'Patient not found' });
  try {
    const p = await pool.query('SELECT 1 FROM patients WHERE id = $1', [id]);
    if (!p.rowCount) return res.status(404).json({ error: 'Patient not found' });
    const r = await pool.query(
      `SELECT e.prescription, to_char(e.recorded_on, 'YYYY-MM-DD') AS recorded_on, d.name AS doctor
       FROM emr_records e LEFT JOIN doctors d ON d.id = e.doctor_id
       WHERE e.patient_id = $1 AND COALESCE(e.prescription, '') <> ''
       ORDER BY e.recorded_on DESC, e.id DESC LIMIT 1`, [id]);
    res.json(r.rows[0] || null);
  } catch (err) { fail(res, err); }
});

router.post('/', async (req, res) => {
  const b = req.body || {};
  const name = String(b.name ?? '').trim();
  const strength = String(b.strength ?? '').trim();
  const category = String(b.category ?? '');
  const stock = whole(b.stock ?? 0, 0, MAX_STOCK);
  const unit = price(b.unit_price ?? 0);
  const expiry = parseMonth(b.expiry);
  if (name.length < 2 || name.length > 100) return res.status(400).json({ error: 'Medicine name must be 2–100 characters' });
  if (strength.length > 30) return res.status(400).json({ error: 'Strength can be at most 30 characters' });
  if (!CATEGORIES.includes(category)) return res.status(400).json({ error: 'Choose a category' });
  if (stock === null) return res.status(400).json({ error: 'Starting stock must be a whole number (0 or more)' });
  if (unit === null) return res.status(400).json({ error: 'Unit price must be a number with at most 2 decimals' });
  if (!expiry) return res.status(400).json({ error: 'Choose a valid expiry month' });
  try {
    const ins = await pool.query(
      `INSERT INTO medicines (name, strength, category, stock, unit_price, expiry_date)
       SELECT $1, $2, $3, $4, $5, (date_trunc('month', ($6::text || '-01')::date) + interval '1 month - 1 day')::date
       WHERE (date_trunc('month', ($6::text || '-01')::date) + interval '1 month - 1 day')::date >= CURRENT_DATE
       RETURNING id`, [name, strength, category, stock, unit, expiry]);
    if (!ins.rowCount) return res.status(400).json({ error: 'That expiry month has already passed' });
    res.status(201).json(await one(pool, ins.rows[0].id));
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: `${name}${strength ? ' ' + strength : ''} is already in the inventory — use Restock instead` });
    console.error(err);
    fail(res, err);
  }
});

router.post('/:id/restock', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Medicine not found' });
  const units = whole(req.body?.units, 1, MAX_STOCK);
  const expiry = parseMonth(req.body?.expiry);
  if (units === null) return res.status(400).json({ error: 'Units received must be a whole number of at least 1' });
  if (!expiry) return res.status(400).json({ error: 'Choose a valid batch expiry month' });
  try {
    const out = await withMedicine(id, async (db) => {
      const m = (await db.query('SELECT stock, expiry_date FROM medicines WHERE id = $1', [id])).rows[0];
      if (m.stock + units > MAX_STOCK) return { status: 400, error: 'That would take the stock above the maximum allowed' };
      // the new batch must not already be expired; the card keeps showing the EARLIEST expiry still on the shelf
      const upd = await db.query(
        `WITH nb AS (SELECT (date_trunc('month', ($2::text || '-01')::date) + interval '1 month - 1 day')::date AS d)
         UPDATE medicines SET stock = stock + $1,
           expiry_date = CASE WHEN stock = 0 OR expiry_date < CURRENT_DATE THEN (SELECT d FROM nb) ELSE LEAST(expiry_date, (SELECT d FROM nb)) END
         WHERE id = $3 AND (SELECT d FROM nb) >= CURRENT_DATE RETURNING id`, [units, expiry, id]);
      if (!upd.rowCount) return { status: 400, error: 'That batch expiry month has already passed' };
      await db.query(`UPDATE pharmacy_orders SET status = 'received' WHERE medicine_id = $1 AND status = 'sent'`, [id]);
      // remember the restock for the Pharmacy report (skipped if reports.sql has not been run yet)
      if ((await db.query(`SELECT to_regclass('restock_log') AS t`)).rows[0].t) {
        await db.query(`INSERT INTO restock_log (medicine_id, units, batch_expiry) VALUES ($1, $2, ($3::text || '-01')::date)`, [id, units, expiry]);
      }
      return { body: await one(db, id) };
    });
    send(res, out);
  } catch (err) { console.error(err); fail(res, err); }
});

router.post('/:id/order', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Medicine not found' });
  const quantity = whole(req.body?.quantity, 1, 1000000);
  const supplier = String(req.body?.supplier ?? '').trim();
  const note = String(req.body?.note ?? '').trim();
  if (quantity === null) return res.status(400).json({ error: 'Quantity must be a whole number between 1 and 1,000,000' });
  if (supplier.length < 2 || supplier.length > 100) return res.status(400).json({ error: 'Supplier name must be 2–100 characters' });
  if (note.length > 300) return res.status(400).json({ error: 'Note can be at most 300 characters' });
  try {
    const out = await withMedicine(id, async (db) => {
      const r = await db.query(
        `INSERT INTO pharmacy_orders (medicine_id, quantity, supplier, note, est_cost)
         SELECT id, $2, $3, $4, ROUND(unit_price * $2::int, 2) FROM medicines WHERE id = $1
         RETURNING id, quantity, supplier, est_cost::float8 AS est_cost`, [id, quantity, supplier, note || null]);
      return { body: { order: r.rows[0], medicine: await one(db, id) } };
    });
    send(res, out, 201);
  } catch (err) { console.error(err); fail(res, err); }
});

router.post('/:id/dispose', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Medicine not found' });
  const units = whole(req.body?.units, 1, MAX_STOCK);
  const reason = String(req.body?.reason ?? '');
  if (units === null) return res.status(400).json({ error: 'Units to dispose must be a whole number of at least 1' });
  if (!REASONS.includes(reason)) return res.status(400).json({ error: 'Choose a reason' });
  try {
    const out = await withMedicine(id, async (db) => {
      const m = (await db.query('SELECT stock FROM medicines WHERE id = $1', [id])).rows[0];
      if (units > m.stock) return { status: 409, error: `Only ${m.stock} units are in stock` };
      await db.query('UPDATE medicines SET stock = stock - $1 WHERE id = $2', [units, id]);
      await db.query('INSERT INTO disposals (medicine_id, units, reason) VALUES ($1, $2, $3)', [id, units, reason]);
      return { body: await one(db, id) };
    });
    send(res, out);
  } catch (err) { console.error(err); fail(res, err); }
});

// Process Prescription: take stock out and add the cost to the patient's bill
router.post('/dispense', async (req, res) => {
  const patientId = whole(req.body?.patient_id, 1, 2147483647);
  const medicineId = whole(req.body?.medicine_id, 1, 2147483647);
  const quantity = whole(req.body?.quantity, 1, MAX_STOCK);
  if (patientId === null) return res.status(400).json({ error: 'Choose a patient' });
  if (medicineId === null) return res.status(400).json({ error: 'Choose a medicine' });
  if (quantity === null) return res.status(400).json({ error: 'Quantity must be a whole number of at least 1' });
  try {
    const pat = await pool.query('SELECT name FROM patients WHERE id = $1', [patientId]);
    if (!pat.rowCount) return res.status(404).json({ error: 'Patient not found' });
    const out = await withMedicine(medicineId, async (db) => {
      const m = await one(db, medicineId);
      if (m.expired) return { status: 409, error: `${m.name} ${m.strength} has expired and cannot be dispensed` };
      if (quantity > m.stock) return { status: 409, error: `Only ${m.stock} units of ${m.name} ${m.strength} are in stock` };
      await db.query('UPDATE medicines SET stock = stock - $1 WHERE id = $2', [quantity, medicineId]);
      const d = await db.query(
        `INSERT INTO dispenses (patient_id, medicine_id, quantity, unit_price, total)
         VALUES ($1, $2, $3, $4, ROUND($4::numeric * $3::int, 2)) RETURNING id, quantity, total::float8 AS total`,
        [patientId, medicineId, quantity, m.unit_price]);
      return { body: { dispense: d.rows[0], patient: pat.rows[0].name, medicine: await one(db, medicineId) } };
    });
    send(res, out, 201);
  } catch (err) { console.error(err); fail(res, err); }
});

module.exports = router;
