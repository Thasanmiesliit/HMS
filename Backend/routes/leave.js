// Leave requests for doctors and staff.
// Mounted in server.js as:  app.use('/api/leave', require('./routes/leave'));
const express = require('express');
const pool = require('../db');
const { validDate, parseId, fail } = require('../lib/people');

const router = express.Router();
const TYPES = ['annual', 'sick', 'casual', 'other'];
const STATUSES = ['pending', 'approved', 'rejected', 'cancelled'];
const MAX_DAYS = 60;
const PAGE = 8;

const PEOPLE = `
  SELECT 'doctor' AS kind, id, name, department, 'Doctor' AS role FROM doctors
  UNION ALL SELECT 'staff', id, name, department, initcap(kind) FROM staff`;

const SELECT = `
  SELECT l.id, l.person_kind, l.person_id, p.name AS person_name, p.department, p.role,
         l.leave_type, to_char(l.from_date, 'YYYY-MM-DD') AS from_date, to_char(l.to_date, 'YYYY-MM-DD') AS to_date,
         (l.to_date - l.from_date + 1) AS days, l.reason, l.status,
         to_char(l.created_at, 'YYYY-MM-DD') AS requested_on
  FROM leave_requests l
  JOIN (${PEOPLE}) p ON p.kind = l.person_kind AND p.id = l.person_id`;

const todayStr = async () => (await pool.query(`SELECT to_char(CURRENT_DATE, 'YYYY-MM-DD') AS d`)).rows[0].d;

router.get('/', async (req, res) => {
  try {
    const status = String(req.query.status ?? '');
    if (status && !STATUSES.includes(status)) return res.status(400).json({ error: 'Status is not valid' });
    const q = String(req.query.q ?? '').trim().slice(0, 100);
    const page = Math.max(Number.parseInt(String(req.query.page ?? '1'), 10) || 1, 1);

    const params = [];
    const where = [];
    if (q) { params.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`); where.push(`p.name ILIKE $${params.length}`); }
    const base = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const counts = (await pool.query(
      `SELECT l.status, COUNT(*)::int AS n FROM leave_requests l JOIN (${PEOPLE}) p ON p.kind = l.person_kind AND p.id = l.person_id ${base} GROUP BY l.status`, params)).rows;
    const c = { all: 0, pending: 0, approved: 0, rejected: 0, cancelled: 0 };
    counts.forEach((r) => { c[r.status] = r.n; c.all += r.n; });
    const away = (await pool.query(
      `SELECT COUNT(*)::int AS n FROM leave_requests WHERE status = 'approved' AND CURRENT_DATE BETWEEN from_date AND to_date`)).rows[0].n;

    const listParams = [...params];
    const listWhere = [...where];
    if (status) { listParams.push(status); listWhere.push(`l.status = $${listParams.length}`); }
    const total = status ? c[status] : c.all;
    const pages = Math.max(Math.ceil(total / PAGE), 1);
    const cur = Math.min(page, pages);
    listParams.push(PAGE, (cur - 1) * PAGE);
    const items = (await pool.query(
      `${SELECT} ${listWhere.length ? 'WHERE ' + listWhere.join(' AND ') : ''}
       ORDER BY (l.status = 'pending') DESC, l.from_date DESC, l.id DESC
       LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`, listParams)).rows;
    res.json({ items, total, page: cur, pages, page_size: PAGE, counts: c, away_today: away });
  } catch (err) {
    fail(res, err);
  }
});

router.post('/', async (req, res) => {
  const b = req.body || {};
  const id = parseId(b.person_id);
  const reason = String(b.reason ?? '').trim();
  if (!['doctor', 'staff'].includes(b.person_kind) || id === null) return res.status(400).json({ error: 'Choose a team member' });
  if (!TYPES.includes(b.leave_type)) return res.status(400).json({ error: 'Choose a leave type' });
  if (!validDate(b.from_date) || !validDate(b.to_date)) return res.status(400).json({ error: 'Choose valid dates' });
  if (b.to_date < b.from_date) return res.status(400).json({ error: 'The last day can’t be before the first day' });
  if (reason.length < 3 || reason.length > 300) return res.status(400).json({ error: 'Give a short reason (3–300 characters)' });
  const days = (Date.parse(b.to_date) - Date.parse(b.from_date)) / 86400000 + 1;
  if (days > MAX_DAYS) return res.status(400).json({ error: `Leave can be at most ${MAX_DAYS} days at a time` });

  try {
    if (b.from_date < (await todayStr())) return res.status(400).json({ error: 'Leave can’t start in the past' });
    const person = (await pool.query(`SELECT name FROM (${PEOPLE}) p WHERE p.kind = $1 AND p.id = $2`, [b.person_kind, id])).rows[0];
    if (!person) return res.status(404).json({ error: 'Team member not found' });

    // one person can't have two live requests on the same day (checked and inserted together)
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1)', [2e9 + id * 2 + (b.person_kind === 'doctor' ? 0 : 1)]);
      const clash = await client.query(
        `SELECT to_char(from_date, 'DD Mon') AS f, to_char(to_date, 'DD Mon') AS t FROM leave_requests
         WHERE person_kind = $1 AND person_id = $2 AND status IN ('pending', 'approved') AND from_date <= $4::date AND to_date >= $3::date LIMIT 1`,
        [b.person_kind, id, b.from_date, b.to_date]);
      if (clash.rowCount) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: `${person.name} already has leave from ${clash.rows[0].f} to ${clash.rows[0].t}` });
      }
      const ins = await client.query(
        `INSERT INTO leave_requests (person_kind, person_id, leave_type, from_date, to_date, reason) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [b.person_kind, id, b.leave_type, b.from_date, b.to_date, reason]);
      await client.query('COMMIT');
      res.status(201).json((await pool.query(`${SELECT} WHERE l.id = $1`, [ins.rows[0].id])).rows[0]);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    fail(res, err);
  }
});

// pending -> approved | rejected | cancelled;   approved -> cancelled (only while it hasn't finished)
router.patch('/:id/status', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Leave request not found' });
  const next = req.body?.status;
  if (!['approved', 'rejected', 'cancelled'].includes(next)) return res.status(400).json({ error: 'Status is not valid' });
  try {
    const cur = (await pool.query(`SELECT status, to_char(to_date, 'YYYY-MM-DD') AS to_date FROM leave_requests WHERE id = $1`, [id])).rows[0];
    if (!cur) return res.status(404).json({ error: 'Leave request not found' });
    const ok = (cur.status === 'pending') || (cur.status === 'approved' && next === 'cancelled' && cur.to_date >= (await todayStr()));
    if (!ok) return res.status(409).json({ error: `A ${cur.status} request can’t be changed to ${next}` });
    await pool.query('UPDATE leave_requests SET status = $1, decided_at = NOW() WHERE id = $2', [next, id]);
    res.json((await pool.query(`${SELECT} WHERE l.id = $1`, [id])).rows[0]);
  } catch (err) {
    fail(res, err);
  }
});

module.exports = router;
