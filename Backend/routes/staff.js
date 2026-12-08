// Nurses, attendants and other staff: list, add, edit, delete, change password.
// Mounted in server.js as:  app.use('/api/staff', require('./routes/staff'));
const express = require('express');
const pool = require('../db');
const { validateMember, parseId, checkPassword, hashPassword, fail } = require('../lib/people');

const router = express.Router();
const KINDS = ['nurse', 'attendant', 'staff'];
const validate = (body) => {
  const kind = body?.kind;
  if (!KINDS.includes(kind)) return { error: 'Member type must be nurse, attendant or staff' };
  const r = validateMember(body, { statuses: ['on_duty', 'off_duty'] });
  return r.error ? r : { value: { ...r.value, kind } };
};

const SELECT = `
  SELECT s.id, s.kind, s.name, s.title, s.department, s.years_experience, s.status, s.phone, s.email, s.avatar,
         to_char(s.shift_start, 'HH24:MI') AS shift_start, to_char(s.shift_end, 'HH24:MI') AS shift_end
  FROM staff s`;

router.get('/', async (req, res) => {
  try {
    const kind = String(req.query.kind ?? '');
    if (kind && !KINDS.includes(kind)) return res.status(400).json({ error: 'Type is not valid' });
    const q = String(req.query.q ?? '').trim().slice(0, 100);
    const params = [];
    const where = [];
    if (kind) { params.push(kind); where.push(`s.kind = $${params.length}`); }
    if (q) { params.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`); where.push(`(s.name ILIKE $${params.length} OR s.title ILIKE $${params.length})`); }
    const rows = await pool.query(`${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY s.kind, s.name`, params);
    const counts = await pool.query(`SELECT kind, COUNT(*)::int AS n FROM staff GROUP BY kind`);
    const by = { nurse: 0, attendant: 0, staff: 0 };
    counts.rows.forEach((r) => { by[r.kind] = r.n; });
    res.json({ items: rows.rows, counts: { all: by.nurse + by.attendant + by.staff, ...by } });
  } catch (err) {
    fail(res, err);
  }
});

router.post('/', async (req, res) => {
  const { error, value: v } = validate(req.body);
  if (error) return res.status(400).json({ error });
  try {
    const ins = await pool.query(
      `INSERT INTO staff (kind, name, title, department, years_experience, status, shift_start, shift_end, phone, email, avatar)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [v.kind, v.name, v.title, v.department, v.years, v.status, v.shift_start, v.shift_end, v.phone, v.email, v.avatar]
    );
    res.status(201).json((await pool.query(`${SELECT} WHERE s.id = $1`, [ins.rows[0].id])).rows[0]);
  } catch (err) {
    fail(res, err);
  }
});

router.put('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Staff member not found' });
  const { error, value: v } = validate(req.body);
  if (error) return res.status(400).json({ error });
  try {
    const upd = await pool.query(
      `UPDATE staff SET kind=$1, name=$2, title=$3, department=$4, years_experience=$5, status=$6, shift_start=$7, shift_end=$8,
              phone=$9, email=$10, avatar=$11 WHERE id=$12 RETURNING id`,
      [v.kind, v.name, v.title, v.department, v.years, v.status, v.shift_start, v.shift_end, v.phone, v.email, v.avatar, id]
    );
    if (upd.rowCount === 0) return res.status(404).json({ error: 'Staff member not found' });
    res.json((await pool.query(`${SELECT} WHERE s.id = $1`, [id])).rows[0]);
  } catch (err) {
    fail(res, err);
  }
});

router.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Staff member not found' });
  try {
    const r = await pool.query('DELETE FROM staff WHERE id = $1', [id]);
    if (r.rowCount === 0) return res.status(404).json({ error: 'Staff member not found' });
    await pool.query(`DELETE FROM attendance WHERE person_kind = 'staff' AND person_id = $1`, [id]);
    await pool.query(`DELETE FROM leave_requests WHERE person_kind = 'staff' AND person_id = $1`, [id]);
    res.json({ ok: true });
  } catch (err) {
    fail(res, err);
  }
});

router.post('/:id/password', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Staff member not found' });
  const problem = checkPassword(req.body?.password);
  if (problem) return res.status(400).json({ error: problem });
  try {
    const r = await pool.query('UPDATE staff SET password_hash = $1 WHERE id = $2', [hashPassword(req.body.password), id]);
    if (r.rowCount === 0) return res.status(404).json({ error: 'Staff member not found' });
    res.json({ ok: true });
  } catch (err) {
    fail(res, err);
  }
});

module.exports = router;
