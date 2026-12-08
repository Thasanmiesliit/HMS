// Daily attendance for doctors and staff.
// Mounted in server.js as:  app.use('/api/attendance', require('./routes/attendance'));
const express = require('express');
const pool = require('../db');
const { TIME, validDate, parseId, fail } = require('../lib/people');

const router = express.Router();
const GRACE = 15; // minutes after shift start before a check-in counts as "late"
const KINDS = ['doctor', 'staff'];
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

const PEOPLE = `
  SELECT 'doctor' AS kind, id, name, title AS position, department, 'Doctor' AS role, shift_start, shift_end FROM doctors
  UNION ALL
  SELECT 'staff', id, name, title, department, initcap(kind), shift_start, shift_end FROM staff`;

function statusOf(r) {
  if (r.absent) return 'absent';
  if (r.check_in) return mins(r.check_in) > mins(r.shift_start) + GRACE ? 'late' : 'present';
  if (r.on_leave) return 'on_leave';
  return 'not_marked';
}

async function today() {
  return (await pool.query(`SELECT to_char(CURRENT_DATE, 'YYYY-MM-DD') AS d, to_char(LOCALTIME, 'HH24:MI') AS t`)).rows[0];
}

router.get('/', async (req, res) => {
  try {
    const now = await today();
    const date = String(req.query.date ?? now.d);
    if (!validDate(date)) return res.status(400).json({ error: 'Date is not valid' });
    const kind = String(req.query.kind ?? '');
    if (kind && !['doctor', 'nurse', 'attendant', 'staff'].includes(kind)) return res.status(400).json({ error: 'Type is not valid' });
    const q = String(req.query.q ?? '').trim().slice(0, 100).toLowerCase();

    const rows = (await pool.query(
      `SELECT p.kind, p.id, p.name, p.position, p.department, p.role,
              to_char(p.shift_start, 'HH24:MI') AS shift_start, to_char(p.shift_end, 'HH24:MI') AS shift_end,
              to_char(a.check_in, 'HH24:MI') AS check_in, to_char(a.check_out, 'HH24:MI') AS check_out,
              COALESCE(a.absent, FALSE) AS absent,
              EXISTS (SELECT 1 FROM leave_requests l WHERE l.person_kind = p.kind AND l.person_id = p.id
                        AND l.status = 'approved' AND $1::date BETWEEN l.from_date AND l.to_date) AS on_leave
       FROM (${PEOPLE}) p
       LEFT JOIN attendance a ON a.person_kind = p.kind AND a.person_id = p.id AND a.day = $1::date
       ORDER BY p.name`, [date])).rows;

    let items = rows.map((r) => ({ ...r, status: statusOf(r) }));
    const counts = { all: items.length, present: 0, late: 0, absent: 0, on_leave: 0, not_marked: 0 };
    items.forEach((r) => { counts[r.status] += 1; });
    if (kind) items = items.filter((r) => r.role.toLowerCase() === kind);
    if (q) items = items.filter((r) => r.name.toLowerCase().includes(q) || r.department.toLowerCase().includes(q));
    const status = String(req.query.status ?? '');
    if (status) {
      if (!(status in counts) || status === 'all') return res.status(400).json({ error: 'Status is not valid' });
      items = items.filter((r) => r.status === status);
    }
    res.json({ date, is_today: date === now.d, now: now.t, grace: GRACE, counts, items });
  } catch (err) {
    fail(res, err);
  }
});

// { kind: 'doctor'|'staff', id, date, action: 'check_in'|'check_out'|'absent'|'clear', time?: 'HH:MM' }
router.post('/mark', async (req, res) => {
  const b = req.body || {};
  const id = parseId(b.id);
  if (!KINDS.includes(b.kind) || id === null) return res.status(400).json({ error: 'Choose a team member' });
  if (!validDate(b.date)) return res.status(400).json({ error: 'Date is not valid' });
  if (!['check_in', 'check_out', 'absent', 'clear'].includes(b.action)) return res.status(400).json({ error: 'Action is not valid' });
  if (b.time != null && (typeof b.time !== 'string' || !TIME.test(b.time))) return res.status(400).json({ error: 'Time must look like 09:00' });

  try {
    const now = await today();
    if (b.date > now.d) return res.status(400).json({ error: "You can't mark attendance for a future day" });
    const person = (await pool.query(`SELECT * FROM (${PEOPLE}) p WHERE p.kind = $1 AND p.id = $2`, [b.kind, id])).rows[0];
    if (!person) return res.status(404).json({ error: 'Team member not found' });

    const cur = (await pool.query(
      `SELECT to_char(check_in, 'HH24:MI') AS check_in, to_char(check_out, 'HH24:MI') AS check_out, absent
       FROM attendance WHERE person_kind = $1 AND person_id = $2 AND day = $3`, [b.kind, id, b.date])).rows[0];

    // A time is needed for check in/out; today it defaults to "now", past days must say which time
    const time = b.time ?? (b.date === now.d ? now.t : null);
    if ((b.action === 'check_in' || b.action === 'check_out') && !time) return res.status(400).json({ error: 'Enter the time' });
    if (time && b.date === now.d && time > now.t) return res.status(400).json({ error: "That time hasn't happened yet today" });

    if (b.action === 'clear') {
      await pool.query('DELETE FROM attendance WHERE person_kind = $1 AND person_id = $2 AND day = $3', [b.kind, id, b.date]);
    } else if (b.action === 'absent') {
      await pool.query(
        `INSERT INTO attendance (person_kind, person_id, day, check_in, check_out, absent) VALUES ($1, $2, $3, NULL, NULL, TRUE)
         ON CONFLICT (person_kind, person_id, day) DO UPDATE SET check_in = NULL, check_out = NULL, absent = TRUE`, [b.kind, id, b.date]);
    } else if (b.action === 'check_in') {
      const leave = await pool.query(
        `SELECT 1 FROM leave_requests WHERE person_kind = $1 AND person_id = $2 AND status = 'approved' AND $3::date BETWEEN from_date AND to_date`,
        [b.kind, id, b.date]);
      if (leave.rowCount) return res.status(409).json({ error: `${person.name} is on approved leave that day` });
      if (cur?.check_out && time >= cur.check_out) return res.status(409).json({ error: 'Check-in must be before the check-out time' });
      await pool.query(
        `INSERT INTO attendance (person_kind, person_id, day, check_in, absent) VALUES ($1, $2, $3, $4, FALSE)
         ON CONFLICT (person_kind, person_id, day) DO UPDATE SET check_in = $4, absent = FALSE`, [b.kind, id, b.date, time]);
    } else {
      if (!cur?.check_in) return res.status(409).json({ error: `${person.name} hasn't checked in yet` });
      if (time <= cur.check_in) return res.status(409).json({ error: `Check-out must be after the check-in time (${cur.check_in})` });
      await pool.query('UPDATE attendance SET check_out = $4 WHERE person_kind = $1 AND person_id = $2 AND day = $3', [b.kind, id, b.date, time]);
    }
    res.json({ ok: true });
  } catch (err) {
    fail(res, err);
  }
});

module.exports = router;
