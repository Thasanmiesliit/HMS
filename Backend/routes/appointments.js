// Appointments API: list, summary, calendar dots, doctor schedule, availability, book, edit/reschedule, status changes.
// Mounted in server.js as:  app.use('/api/appointments', require('./routes/appointments'));
const express = require('express');
const pool = require('../db');

const router = express.Router();

const STATUSES = ['scheduled', 'confirmed', 'checked_in', 'in_progress', 'completed', 'cancelled'];
// which status may follow which (completed and cancelled are final)
const NEXT = {
  scheduled: ['confirmed', 'cancelled'],
  confirmed: ['checked_in', 'cancelled'],
  checked_in: ['in_progress', 'cancelled'],
  in_progress: ['completed'],
  completed: [],
  cancelled: [],
};
const DURATION = 45; // minutes, every visit
const FIRST_START = 9 * 60; // 09:00
const LAST_START = 15 * 60; // 15:00
const AXIS_END = 13 * 60; // the timeline shows 09:00-13:00, later times are the afternoon walk-in slots
const WALKIN_TIMES = ['13:00', '13:30', '14:00', '14:30', '15:00'];
const WALKIN_LENGTH = 30;
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const parseId = (raw) => (/^\d+$/.test(String(raw)) ? Number(raw) : null);
const validDate = (s) => {
  if (typeof s !== 'string' || !ISO_DATE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s; // 2026-13-45 would throw otherwise
};
const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const fromMin = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const fail = (res, err) => { console.error(err); res.status(500).json({ error: 'Something went wrong on the server.' }); };

const SELECT_APPT = `
  SELECT a.id, a.patient_id, p.name AS patient_name, p.patient_code,
         a.doctor_id, d.name AS doctor_name, d.department,
         to_char(a.starts_at, 'YYYY-MM-DD') AS date,
         to_char(a.starts_at, 'HH24:MI') AS time,
         to_char(a.starts_at + interval '${DURATION} minutes', 'HH24:MI') AS end_time,
         a.status
  FROM appointments a
  JOIN patients p ON p.id = a.patient_id
  JOIN doctors  d ON d.id = a.doctor_id`;

const getAppointment = async (db, id) => (await db.query(`${SELECT_APPT} WHERE a.id = $1`, [id])).rows[0] || null;

// does [start, start+45min) clash with a non-cancelled appointment of this doctor / patient?
async function findClash(db, { column, value, startsAt, excludeId }) {
  const r = await db.query(
    `SELECT a.id, to_char(a.starts_at, 'HH24:MI') AS time FROM appointments a
     WHERE a.${column} = $1 AND a.status <> 'cancelled'
       AND a.starts_at < ($2::timestamp + interval '${DURATION} minutes')
       AND a.starts_at + interval '${DURATION} minutes' > $2::timestamp
       AND ($3::int IS NULL OR a.id <> $3)
     LIMIT 1`,
    [value, startsAt, excludeId ?? null],
  );
  return r.rows[0] || null;
}

// ---------- LIST: GET /api/appointments?date=&status=&doctor_id=&q=&page=&limit= ----------
router.get('/', async (req, res) => {
  try {
    const date = String(req.query.date ?? '');
    const status = String(req.query.status ?? '');
    const doctorId = req.query.doctor_id ? parseId(req.query.doctor_id) : null;
    const q = String(req.query.q ?? '').trim().replace(/^#/, '').slice(0, 60);
    if (date && !validDate(date)) return res.status(400).json({ error: 'Date is not valid' });
    if (status && !STATUSES.includes(status)) return res.status(400).json({ error: 'Status is not valid' });
    if (req.query.doctor_id && doctorId === null) return res.status(400).json({ error: 'Doctor is not valid' });
    const limit = Math.min(Math.max(Number.parseInt(String(req.query.limit ?? '10'), 10) || 10, 1), 50);

    const params = [];
    const where = [];
    if (date) { params.push(date); where.push(`a.starts_at::date = $${params.length}::date`); }
    if (doctorId) { params.push(doctorId); where.push(`a.doctor_id = $${params.length}`); }
    if (q) {
      params.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
      where.push(`(p.name ILIKE $${params.length} OR p.patient_code ILIKE $${params.length} OR d.name ILIKE $${params.length})`);
    }
    const base = where.length ? 'WHERE ' + where.join(' AND ') : '';

    const fullParams = [...params];
    // "All" means every status except cancelled
    let statusSql = `a.status <> 'cancelled'`;
    if (status) { fullParams.push(status); statusSql = `a.status = $${fullParams.length}`; }
    const full = (base ? base + ' AND ' : 'WHERE ') + statusSql;

    const FROM = `FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN doctors d ON d.id = a.doctor_id`;
    const [countR, totalR] = await Promise.all([
      pool.query(`SELECT a.status, count(*)::int AS n ${FROM} ${base} GROUP BY a.status`, params),
      pool.query(`SELECT count(*)::int AS n ${FROM} ${full}`, fullParams),
    ]);
    const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
    for (const row of countR.rows) counts[row.status] = row.n;
    counts.all = STATUSES.filter((s) => s !== 'cancelled').reduce((sum, s) => sum + counts[s], 0);

    const total = totalR.rows[0].n;
    const pages = Math.max(1, Math.ceil(total / limit));
    const wanted = Number.parseInt(String(req.query.page ?? '1'), 10);
    const page = Math.min(Math.max(Number.isNaN(wanted) ? 1 : wanted, 1), pages);

    const rows = await pool.query(
      `${SELECT_APPT} ${full} ORDER BY a.starts_at, a.id LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
      fullParams,
    );
    res.json({ items: rows.rows, total, page, pages, page_size: limit, counts });
  } catch (err) {
    fail(res, err);
  }
});

// ---------- SUMMARY for the banner and the sidebar badge (always about TODAY) ----------
router.get('/summary', async (req, res) => {
  try {
    const sched = await buildSchedule(pool, null);
    const total = await pool.query(
      `SELECT count(*)::int AS n FROM appointments WHERE starts_at::date = CURRENT_DATE AND status <> 'cancelled'`);
    const next = await pool.query(
      `SELECT p.name AS patient, to_char(a.starts_at, 'HH24:MI') AS time
       FROM appointments a JOIN patients p ON p.id = a.patient_id
       WHERE a.starts_at::date = CURRENT_DATE AND a.starts_at >= now()
         AND a.status IN ('scheduled', 'confirmed', 'checked_in')
       ORDER BY a.starts_at LIMIT 1`);
    res.json({ date: sched.date, today_total: total.rows[0].n, open_slots: sched.open_total, next_up: next.rows[0] || null });
  } catch (err) {
    fail(res, err);
  }
});

// ---------- CALENDAR DOTS: GET /api/appointments/calendar?month=2026-10 ----------
router.get('/calendar', async (req, res) => {
  try {
    const month = String(req.query.month ?? '');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({ error: 'Month must look like 2026-10' });
    const r = await pool.query(
      `SELECT to_char(starts_at, 'YYYY-MM-DD') AS date, count(*)::int AS count
       FROM appointments
       WHERE starts_at >= ($1 || '-01')::date AND starts_at < (($1 || '-01')::date + interval '1 month') AND status <> 'cancelled'
       GROUP BY 1 ORDER BY 1`,
      [month],
    );
    res.json(r.rows);
  } catch (err) {
    fail(res, err);
  }
});

// ---------- DOCTOR SCHEDULE for one day ----------
async function buildSchedule(db, date) {
  const dayR = await db.query(date ? `SELECT $1::date::text AS d, ($1::date = CURRENT_DATE) AS is_today` : `SELECT CURRENT_DATE::text AS d, true AS is_today`, date ? [date] : []);
  const day = dayR.rows[0].d;
  const isToday = dayR.rows[0].is_today;
  const nowMin = isToday ? (await db.query(`SELECT to_char(now(), 'HH24:MI') AS t`)).rows[0].t : null;

  const docs = (await db.query(`SELECT id, name, title, department, status FROM doctors ORDER BY id`)).rows;
  const appts = (await db.query(
    `${SELECT_APPT} WHERE a.starts_at::date = $1::date AND a.status <> 'cancelled' ORDER BY a.starts_at`, [day])).rows;

  let openTotal = 0;
  const doctors = docs.map((d) => {
    const mine = appts.filter((a) => a.doctor_id === d.id);
    const onLeave = isToday && d.status === 'off_duty';
    const free = onLeave ? [] : WALKIN_TIMES.filter((t) => {
      const s = toMin(t);
      if (isToday && nowMin && s < toMin(nowMin)) return false; // slot already passed
      return !mine.some((a) => toMin(a.time) < s + WALKIN_LENGTH && toMin(a.time) + DURATION > s);
    });
    openTotal += free.length;
    return {
      id: d.id, name: d.name, title: d.title, department: d.department, on_leave: onLeave,
      appointments: mine.filter((a) => toMin(a.time) < AXIS_END).map((a) => ({
        id: a.id, patient: a.patient_name, time: a.time, end_time: a.end_time, status: a.status })),
      afternoon: {
        open: free,
        booked: mine.filter((a) => toMin(a.time) >= AXIS_END).map((a) => ({
          id: a.id, patient: a.patient_name, time: a.time, end_time: a.end_time, status: a.status })),
      },
    };
  });
  return { date: day, is_today: isToday, axis: { start: '09:00', end: fromMin(AXIS_END) }, doctors, open_total: openTotal };
}

router.get('/schedule', async (req, res) => {
  try {
    const date = String(req.query.date ?? '');
    if (date && !validDate(date)) return res.status(400).json({ error: 'Date is not valid' });
    res.json(await buildSchedule(pool, date || null));
  } catch (err) {
    fail(res, err);
  }
});

// ---------- AVAILABILITY: which times are already taken (for the time-slot list) ----------
router.get('/availability', async (req, res) => {
  try {
    const doctorId = parseId(req.query.doctor_id);
    const patientId = req.query.patient_id ? parseId(req.query.patient_id) : null;
    const exclude = req.query.exclude ? parseId(req.query.exclude) : null;
    const date = String(req.query.date ?? '');
    if (!doctorId || !validDate(date)) return res.status(400).json({ error: 'Choose a doctor and a valid date' });
    const r = await pool.query(
      `SELECT a.id, to_char(a.starts_at, 'HH24:MI') AS time,
              CASE WHEN a.doctor_id = $1 THEN 'doctor' ELSE 'patient' END AS who
       FROM appointments a
       WHERE a.starts_at::date = $2::date AND a.status <> 'cancelled'
         AND (a.doctor_id = $1 OR ($3::int IS NOT NULL AND a.patient_id = $3))
         AND ($4::int IS NULL OR a.id <> $4)
       ORDER BY a.starts_at`,
      [doctorId, date, patientId, exclude],
    );
    res.json({ duration: DURATION, first: fromMin(FIRST_START), last: fromMin(LAST_START), busy: r.rows });
  } catch (err) {
    fail(res, err);
  }
});

// ---------- ONE APPOINTMENT ----------
router.get('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Appointment not found' });
    const a = await getAppointment(pool, id);
    if (!a) return res.status(404).json({ error: 'Appointment not found' });
    res.json(a);
  } catch (err) {
    fail(res, err);
  }
});

// ---------- shared checks for booking and rescheduling ----------
function readSlot(body) {
  const doctorId = parseId(body?.doctor_id);
  const date = body?.date;
  const time = body?.time;
  if (!doctorId) return { error: 'Choose a doctor' };
  if (!validDate(date)) return { error: 'Choose a valid date' };
  if (typeof time !== 'string' || !TIME.test(time)) return { error: 'Choose a time slot' };
  const m = toMin(time);
  if (m % 15 !== 0 || m < FIRST_START || m > LAST_START) return { error: `Appointments run from ${fromMin(FIRST_START)} to ${fromMin(LAST_START)}, in 15-minute steps` };
  return { doctorId, date, time };
}

// Takes a lock per doctor and per patient so two people booking at the same moment can't both get the slot
async function lockFor(client, doctorId, patientId) {
  await client.query('SELECT pg_advisory_xact_lock($1)', [doctorId]);
  await client.query('SELECT pg_advisory_xact_lock($1)', [1_000_000_000 + patientId]);
}

async function checkSlot(client, { doctorId, patientId, date, time, excludeId, checkPast }) {
  const startsAt = `${date} ${time}`;
  const doc = (await client.query('SELECT name, status, work_days FROM doctors WHERE id = $1', [doctorId])).rows[0];
  if (!doc) return { code: 404, error: 'Doctor not found' };
  // the doctor's regular working days (Monday first); see sql/profile.sql
  const dow = (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7;
  if (doc.work_days && doc.work_days[dow] !== '1') return { code: 409, error: `${doc.name} does not work on ${DAY_NAMES[dow]}s. Choose another day.` };
  if (checkPast) {
    const past = (await client.query(`SELECT $1::timestamp < now() AS past, $1::date = CURRENT_DATE AS today`, [startsAt])).rows[0];
    if (past.past) return { code: 400, error: 'That time has already passed' };
    if (past.today && doc.status === 'off_duty') return { code: 409, error: `${doc.name} is on leave today` };
  }
  const dClash = await findClash(client, { column: 'doctor_id', value: doctorId, startsAt, excludeId });
  if (dClash) return { code: 409, error: `${doc.name} already has a visit at ${dClash.time}. Visits take ${DURATION} minutes, so pick a time ${DURATION} minutes away.` };
  const pClash = await findClash(client, { column: 'patient_id', value: patientId, startsAt, excludeId });
  if (pClash) return { code: 409, error: `This patient already has an appointment at ${pClash.time} that overlaps` };
  return { startsAt };
}

// ---------- BOOK ----------
router.post('/', async (req, res) => {
  const slot = readSlot(req.body);
  if (slot.error) return res.status(400).json({ error: slot.error });
  const patientId = parseId(req.body?.patient_id);
  if (!patientId) return res.status(400).json({ error: 'Choose a patient' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await lockFor(client, slot.doctorId, patientId);
    const p = await client.query('SELECT 1 FROM patients WHERE id = $1', [patientId]);
    if (!p.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Patient not found' }); }
    const ok = await checkSlot(client, { ...slot, patientId, checkPast: true });
    if (ok.error) { await client.query('ROLLBACK'); return res.status(ok.code).json({ error: ok.error }); }
    const ins = await client.query(
      `INSERT INTO appointments (patient_id, doctor_id, starts_at, status) VALUES ($1, $2, $3, 'scheduled') RETURNING id`,
      [patientId, slot.doctorId, ok.startsAt]);
    await client.query('COMMIT');
    res.status(201).json(await getAppointment(pool, ins.rows[0].id));
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    fail(res, err);
  } finally {
    client.release();
  }
});

// ---------- EDIT / RESCHEDULE (doctor, date, time and, if allowed, the next status) ----------
router.put('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Appointment not found' });
  const slot = readSlot(req.body);
  if (slot.error) return res.status(400).json({ error: slot.error });
  const wantStatus = req.body?.status;
  if (!STATUSES.includes(wantStatus)) return res.status(400).json({ error: 'Status is not valid' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cur = (await client.query(
      `SELECT patient_id, doctor_id, to_char(starts_at, 'YYYY-MM-DD') AS date, to_char(starts_at, 'HH24:MI') AS time, status
       FROM appointments WHERE id = $1 FOR UPDATE`, [id])).rows[0];
    if (!cur) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Appointment not found' }); }
    if (NEXT[cur.status].length === 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: `A ${cur.status} appointment can't be changed` });
    }
    if (wantStatus !== cur.status && !NEXT[cur.status].includes(wantStatus)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: `An appointment can't go from ${cur.status} to ${wantStatus}` });
    }
    await lockFor(client, slot.doctorId, cur.patient_id);
    const moved = slot.doctorId !== cur.doctor_id || slot.date !== cur.date || slot.time !== cur.time;
    let startsAt = `${slot.date} ${slot.time}`;
    if (moved) {
      const ok = await checkSlot(client, { ...slot, patientId: cur.patient_id, excludeId: id, checkPast: true });
      if (ok.error) { await client.query('ROLLBACK'); return res.status(ok.code).json({ error: ok.error }); }
      startsAt = ok.startsAt;
    }
    await client.query('UPDATE appointments SET doctor_id = $1, starts_at = $2, status = $3 WHERE id = $4',
      [slot.doctorId, startsAt, wantStatus, id]);
    await client.query('COMMIT');
    res.json(await getAppointment(pool, id));
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    fail(res, err);
  } finally {
    client.release();
  }
});

// ---------- QUICK STATUS CHANGE (Confirm, Check in, Start visit, Complete, Cancel) ----------
router.patch('/:id/status', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Appointment not found' });
    const want = req.body?.status;
    if (!STATUSES.includes(want)) return res.status(400).json({ error: 'Status is not valid' });
    // the WHERE clause makes this safe if two people click at once: it only changes if the status is still what we expect
    const cur = (await pool.query('SELECT status FROM appointments WHERE id = $1', [id])).rows[0];
    if (!cur) return res.status(404).json({ error: 'Appointment not found' });
    if (!NEXT[cur.status].includes(want)) {
      return res.status(409).json({ error: `This appointment is already ${cur.status.replace('_', ' ')}. Refresh to see the latest.` });
    }
    const r = await pool.query('UPDATE appointments SET status = $1 WHERE id = $2 AND status = $3', [want, id, cur.status]);
    if (!r.rowCount) return res.status(409).json({ error: 'Someone just changed this appointment. Refresh to see the latest.' });
    res.json(await getAppointment(pool, id));
  } catch (err) {
    fail(res, err);
  }
});

module.exports = router;
