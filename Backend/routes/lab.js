// Laboratory tests: request -> collect sample -> enter result.
// Mounted in server.js as:  app.use('/api/lab', require('./routes/lab'));
const express = require('express');
const pool = require('../db');
const { TESTS, SAMPLE_TYPES, findTest } = require('../lib/labCatalog');
const { TIME, parseId, fail } = require('../lib/people');

const router = express.Router();
const STATUSES = ['requested', 'sample_collected', 'completed'];
const PAGE = 4;

const SELECT = `
  SELECT t.id, t.patient_id, p.name AS patient_name, p.patient_code, p.age AS patient_age, p.gender AS patient_gender,
         t.test_name, t.priority, t.notes, t.status,
         to_char(t.requested_at, 'YYYY-MM-DD"T"HH24:MI') AS requested_at,
         t.sample_type, t.collected_by, to_char(t.collected_at, 'YYYY-MM-DD"T"HH24:MI') AS collected_at,
         t.results, t.remarks, to_char(t.completed_at, 'YYYY-MM-DD"T"HH24:MI') AS completed_at
  FROM lab_tests t JOIN patients p ON p.id = t.patient_id`;
const one = async (id) => (await pool.query(`${SELECT} WHERE t.id = $1`, [id])).rows[0];

router.get('/catalog', (_req, res) => {
  res.json({ tests: TESTS, sample_types: SAMPLE_TYPES });
});

router.get('/', async (req, res) => {
  try {
    const status = String(req.query.status ?? '');
    if (status && !STATUSES.includes(status)) return res.status(400).json({ error: 'Status is not valid' });
    const page = Math.max(Number.parseInt(String(req.query.page ?? '1'), 10) || 1, 1);

    const rows = (await pool.query('SELECT status, COUNT(*)::int AS n FROM lab_tests GROUP BY status')).rows;
    const counts = { all: 0, requested: 0, sample_collected: 0, completed: 0 };
    rows.forEach((r) => { counts[r.status] = r.n; counts.all += r.n; });

    const total = status ? counts[status] : counts.all;
    const pages = Math.max(Math.ceil(total / PAGE), 1);
    const cur = Math.min(page, pages);
    const params = [];
    let where = '';
    if (status) { params.push(status); where = 'WHERE t.status = $1'; }
    params.push(PAGE, (cur - 1) * PAGE);
    const items = (await pool.query(
      `${SELECT} ${where} ORDER BY t.requested_at DESC, t.id DESC LIMIT $${params.length - 1} OFFSET $${params.length}`, params)).rows;
    res.json({ items, total, page: cur, pages, page_size: PAGE, counts });
  } catch (err) {
    fail(res, err);
  }
});

router.get('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Lab test not found' });
  try {
    const t = await one(id);
    if (!t) return res.status(404).json({ error: 'Lab test not found' });
    res.json(t);
  } catch (err) {
    fail(res, err);
  }
});

router.post('/', async (req, res) => {
  const b = req.body || {};
  const patientId = parseId(b.patient_id);
  const notes = b.notes == null ? '' : String(b.notes).trim();
  if (patientId === null) return res.status(400).json({ error: 'Choose a patient' });
  if (!findTest(b.test)) return res.status(400).json({ error: 'Choose a test from the list' });
  if (!['routine', 'urgent'].includes(b.priority)) return res.status(400).json({ error: 'Priority must be Routine or Urgent' });
  if (notes.length > 300) return res.status(400).json({ error: 'Notes can be at most 300 characters' });
  try {
    if (!(await pool.query('SELECT 1 FROM patients WHERE id = $1', [patientId])).rowCount) return res.status(404).json({ error: 'Patient not found' });
    const ins = await pool.query(
      'INSERT INTO lab_tests (patient_id, test_name, priority, notes) VALUES ($1, $2, $3, $4) RETURNING id',
      [patientId, b.test, b.priority, notes || null]);
    res.status(201).json(await one(ins.rows[0].id));
  } catch (err) {
    fail(res, err);
  }
});

// requested -> sample_collected
router.patch('/:id/collect', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Lab test not found' });
  const b = req.body || {};
  const by = String(b.collected_by ?? '').trim();
  if (!SAMPLE_TYPES.includes(b.sample_type)) return res.status(400).json({ error: 'Choose a sample type' });
  if (by.length < 2 || by.length > 60) return res.status(400).json({ error: 'Enter who collected the sample (2–60 characters)' });
  if (typeof b.time !== 'string' || !TIME.test(b.time)) return res.status(400).json({ error: 'Time must look like 10:42' });
  try {
    const cur = (await pool.query(
      `SELECT status, requested_at, (CURRENT_DATE + $2::time) AS at, (CURRENT_DATE + $2::time) > now() AS future,
              (CURRENT_DATE + $2::time) < date_trunc('minute', requested_at) AS early, to_char(requested_at, 'HH24:MI') AS req_time
       FROM lab_tests WHERE id = $1`, [id, b.time])).rows[0];
    if (!cur) return res.status(404).json({ error: 'Lab test not found' });
    if (cur.status !== 'requested') return res.status(409).json({ error: 'A sample has already been collected for this test' });
    if (cur.future) return res.status(400).json({ error: 'That time hasn’t happened yet today' });
    if (cur.early) return res.status(400).json({ error: `The sample can’t be collected before the request was made (${cur.req_time})` });
    const upd = await pool.query(
      `UPDATE lab_tests SET status = 'sample_collected', sample_type = $2, collected_by = $3, collected_at = CURRENT_DATE + $4::time
       WHERE id = $1 AND status = 'requested'`, [id, b.sample_type, by, b.time]);
    if (!upd.rowCount) return res.status(409).json({ error: 'A sample has already been collected for this test' });
    res.json(await one(id));
  } catch (err) {
    fail(res, err);
  }
});

// sample_collected -> completed.  body: { values: [{ name, value }], remarks }
router.patch('/:id/result', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Lab test not found' });
  const remarks = req.body?.remarks == null ? '' : String(req.body.remarks).trim();
  if (remarks.length > 300) return res.status(400).json({ error: 'Remarks can be at most 300 characters' });
  try {
    const cur = (await pool.query('SELECT test_name, status FROM lab_tests WHERE id = $1', [id])).rows[0];
    if (!cur) return res.status(404).json({ error: 'Lab test not found' });
    if (cur.status === 'requested') return res.status(409).json({ error: 'Collect the sample before entering results' });
    if (cur.status === 'completed') return res.status(409).json({ error: 'This test already has results' });

    const test = findTest(cur.test_name);
    const sent = Array.isArray(req.body?.values) ? req.body.values : [];
    const results = [];
    for (const p of test.params) {
      const raw = sent.find((v) => v && v.name === p.name)?.value;
      const text = raw == null ? '' : String(raw).trim();
      const n = Number(text);
      if (text === '' || !Number.isFinite(n)) return res.status(400).json({ error: `Enter a number for ${p.name}` });
      if (n < 0 || n > 100000) return res.status(400).json({ error: `${p.name} must be between 0 and 100000` });
      results.push({ name: p.name, value: n, unit: p.unit });
    }
    const upd = await pool.query(
      `UPDATE lab_tests SET status = 'completed', results = $2, remarks = $3, completed_at = NOW()
       WHERE id = $1 AND status = 'sample_collected'`, [id, JSON.stringify(results), remarks || null]);
    if (!upd.rowCount) return res.status(409).json({ error: 'This test already has results' });
    res.json(await one(id));
  } catch (err) {
    fail(res, err);
  }
});

module.exports = router;
