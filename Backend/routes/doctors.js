// Doctors API: list, add, edit, delete.
// Mounted in server.js as:  app.use('/api/doctors', require('./routes/doctors'));
const express = require('express');
const pool = require('../db');
const { validateMember, parseId, checkPassword, hashPassword, fail } = require('../lib/people');

const router = express.Router();
const STATUSES = ['on_duty', 'in_surgery', 'off_duty'];

// One doctor row + today's appointments (as JSON) — same shape for list, create and update
const selectDoctor = (day = 'CURRENT_DATE') => `
  SELECT d.id, d.name, d.title, d.department, d.years_experience, d.status, d.phone, d.email, d.avatar, d.work_days,
         to_char(d.shift_start, 'HH24:MI') AS shift_start,
         to_char(d.shift_end, 'HH24:MI')   AS shift_end,
         COALESCE((
           SELECT json_agg(json_build_object(
                    'id', a.id,
                    'time', to_char(a.starts_at, 'HH24:MI'),
                    'status', a.status,
                    'patient', p.name) ORDER BY a.starts_at)
           FROM appointments a
           JOIN patients p ON p.id = a.patient_id
           WHERE a.doctor_id = d.id AND a.starts_at::date = ${day} AND a.status <> 'cancelled'
         ), '[]'::json) AS appointments
  FROM doctors d`;

// work_days: seven 0/1 characters, Monday first, at least one day. Missing = keep the old value (or Mon-Fri for a new doctor).
const validate = (body) => {
  const r = validateMember(body, { statuses: STATUSES });
  if (r.error) return r;
  const w = body?.work_days;
  if (w !== undefined && w !== null) {
    if (typeof w !== 'string' || !/^[01]{7}$/.test(w) || w === '0000000') return { error: 'Choose at least one working day' };
    r.value.work_days = w;
  }
  return r;
};

const DAY = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

router.get('/', async (req, res) => {
  try {
    // optional ?date=2026-10-13 (checked strictly before it goes into the query)
    const date = String(req.query.date ?? '');
    const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? `DATE '${date}'` : 'CURRENT_DATE';
    const result = await pool.query(`${selectDoctor(day)} ORDER BY d.id`);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    fail(res, err);
  }
});

// Everything the Doctor Profile page shows, in one request
router.get('/:id/profile', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null || id > 2147483647) return res.status(404).json({ error: 'Doctor not found' });
  try {
    const d = (await pool.query(`${selectDoctor()} WHERE d.id = $1`, [id])).rows[0];
    if (!d) return res.status(404).json({ error: 'Doctor not found' });
    const day = (await pool.query(`SELECT to_char(CURRENT_DATE, 'YYYY-MM-DD') AS date, (EXTRACT(ISODOW FROM CURRENT_DATE)::int - 1) AS dow`)).rows[0];
    const SEL = `SELECT a.id, a.patient_id, p.name AS patient, p.patient_code, a.status,
                        to_char(a.starts_at, 'YYYY-MM-DD') AS date, to_char(a.starts_at, 'HH24:MI') AS time,
                        to_char(a.starts_at + interval '45 minutes', 'HH24:MI') AS end_time
                 FROM appointments a JOIN patients p ON p.id = a.patient_id`;
    const today = (await pool.query(`${SEL} WHERE a.doctor_id = $1 AND a.starts_at::date = CURRENT_DATE AND a.status <> 'cancelled' ORDER BY a.starts_at, a.id`, [id])).rows;
    const next = (await pool.query(
      `${SEL} WHERE a.doctor_id = $1 AND a.status IN ('scheduled', 'confirmed', 'checked_in', 'in_progress')
         AND a.starts_at + interval '45 minutes' > now() ORDER BY a.starts_at, a.id LIMIT 1`, [id])).rows[0] || null;
    const { appointments, ...doctor } = d;
    res.json({
      doctor,
      today: { date: day.date, works_today: d.work_days[day.dow] === '1' },
      appointments: today,
      next,
      week: DAY.map((label, i) => ({ day: label, works: d.work_days[i] === '1', start: d.shift_start, end: d.shift_end, today: i === day.dow })),
    });
  } catch (err) {
    fail(res, err);
  }
});

router.post('/', async (req, res) => {
  const { error, value: v } = validate(req.body);
  if (error) return res.status(400).json({ error });
  try {
    const ins = await pool.query(
      `INSERT INTO doctors (name, title, department, years_experience, status, shift_start, shift_end, phone, email, avatar, work_days)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, COALESCE($11, '1111100')) RETURNING id`,
      [v.name, v.title, v.department, v.years, v.status, v.shift_start, v.shift_end, v.phone, v.email, v.avatar, v.work_days ?? null]
    );
    const row = await pool.query(`${selectDoctor()} WHERE d.id = $1`, [ins.rows[0].id]);
    res.status(201).json(row.rows[0]);
  } catch (err) {
    console.error(err);
    fail(res, err);
  }
});

router.put('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Doctor not found' });
  const { error, value: v } = validate(req.body);
  if (error) return res.status(400).json({ error });
  try {
    const upd = await pool.query(
      `UPDATE doctors SET name=$1, title=$2, department=$3, years_experience=$4, status=$5, shift_start=$6, shift_end=$7,
              phone=$8, email=$9, avatar=$10, work_days=COALESCE($11, work_days)
       WHERE id=$12 RETURNING id`,
      [v.name, v.title, v.department, v.years, v.status, v.shift_start, v.shift_end, v.phone, v.email, v.avatar, v.work_days ?? null, id]
    );
    if (upd.rowCount === 0) return res.status(404).json({ error: 'Doctor not found' });
    const row = await pool.query(`${selectDoctor()} WHERE d.id = $1`, [id]);
    res.json(row.rows[0]);
  } catch (err) {
    console.error(err);
    fail(res, err);
  }
});

router.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Doctor not found' });
  try {
    const result = await pool.query('DELETE FROM doctors WHERE id = $1', [id]);
    if (result.rowCount === 0) return res.status(404).json({ error: 'Doctor not found' });
    // attendance and leave point at people by kind + id, so tidy them here
    await pool.query(`DELETE FROM attendance WHERE person_kind = 'doctor' AND person_id = $1`, [id]);
    await pool.query(`DELETE FROM leave_requests WHERE person_kind = 'doctor' AND person_id = $1`, [id]);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    fail(res, err);
  }
});

// Change a doctor's password (stored as a hash; the login screen will use it later)
router.post('/:id/password', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Doctor not found' });
  const problem = checkPassword(req.body?.password);
  if (problem) return res.status(400).json({ error: problem });
  try {
    const r = await pool.query('UPDATE doctors SET password_hash = $1 WHERE id = $2', [hashPassword(req.body.password), id]);
    if (r.rowCount === 0) return res.status(404).json({ error: 'Doctor not found' });
    res.json({ ok: true });
  } catch (err) {
    fail(res, err);
  }
});

module.exports = router;
