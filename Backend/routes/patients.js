// Patients API: list (search / filter / pages), add, edit, admit, discharge, history, documents.
// Mounted in server.js as:  app.use('/api/patients', require('./routes/patients'));
const express = require('express');
const { normalizePhone, PHONE_MESSAGE } = require('../lib/phone');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const pool = require('../db');

const router = express.Router();

const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const TYPES = ['outpatient', 'inpatient'];
const PAGE_SIZE = 7;
const BED = /^[A-Za-z0-9-]{1,10}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DOC_TYPES = ['Lab report', 'Imaging', 'Prescription', 'Referral letter', 'Consent form', 'Other'];
const FILE_TYPES = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png' };
const MAX_FILE = 10 * 1024 * 1024; // 10 MB

const parseId = (raw) => (/^\d+$/.test(raw) ? Number(raw) : null);
const validDate = (s) => typeof s === 'string' && ISO_DATE.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) &&
  new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const fail = (res, err) => { console.error(err); res.status(500).json({ error: 'Something went wrong on the server.' }); };

// ---------- one patient row, plus their next appointment and open hospital stay ----------
const SELECT_PATIENT = `
  SELECT p.*,
    (SELECT row_to_json(n) FROM (
       SELECT a.id, to_char(a.starts_at, 'YYYY-MM-DD') AS date, to_char(a.starts_at, 'HH24:MI') AS time,
              a.status, d.name AS doctor, d.department
       FROM appointments a JOIN doctors d ON d.id = a.doctor_id
       WHERE a.patient_id = p.id AND a.starts_at >= now() AND a.status NOT IN ('cancelled', 'completed')
       ORDER BY a.starts_at LIMIT 1) n) AS next_appointment,
    (SELECT row_to_json(s) FROM (
       SELECT ward, bed, admitted_on::text AS admitted_on
       FROM admissions WHERE patient_id = p.id AND discharged_on IS NULL) s) AS admission
  FROM patients p`;

async function getPatient(db, id) {
  const r = await db.query(`${SELECT_PATIENT} WHERE p.id = $1`, [id]);
  return r.rows[0] || null;
}

// ---------- check what the browser sent ----------
function validate(body) {
  const b = body || {};
  const name = String(b.name ?? '').trim();
  const age = b.age === '' || b.age == null ? null : Number(b.age);
  const gender = b.gender ?? null;
  const blood = b.blood_group || null;
  const phone = b.phone ? String(b.phone).trim() : null;
  const department = b.department ? String(b.department).trim() : null;

  if (name.length < 2 || name.length > 100) return { error: 'Name must be 2–100 characters' };
  if (age === null || !Number.isInteger(age) || age < 0 || age > 130) return { error: 'Age must be a whole number from 0 to 130' };
  if (gender !== 'M' && gender !== 'F') return { error: 'Choose Male or Female' };
  if (blood && !BLOOD.includes(blood)) return { error: 'Blood group is not valid' };
  const phoneOk = phone ? normalizePhone(phone) : null;
  if (phone && !phoneOk) return { error: PHONE_MESSAGE };
  if (department && department.length > 50) return { error: 'Department is too long' };
  return { value: { name, age, gender, blood, phone: phoneOk, department } };
}

// ---------- LIST: GET /api/patients?q=&department=&blood=&type=&page= ----------
router.get('/', async (req, res) => {
  try {
    const q = String(req.query.q ?? '').trim().replace(/^#/, '').slice(0, 60);
    const department = String(req.query.department ?? '');
    const blood = String(req.query.blood ?? '');
    const type = String(req.query.type ?? '');
    if (blood && !BLOOD.includes(blood)) return res.status(400).json({ error: 'Blood group is not valid' });
    if (type && !TYPES.includes(type)) return res.status(400).json({ error: 'Type must be outpatient or inpatient' });

    // Filters that are not blood group (used for the blood-group counts too)
    const params = [];
    const where = [];
    if (q) {
      params.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
      where.push(`(p.name ILIKE $${params.length} OR p.phone ILIKE $${params.length} OR p.patient_code ILIKE $${params.length})`);
    }
    if (department) { params.push(department); where.push(`p.department = $${params.length}`); }
    if (type) { params.push(type); where.push(`p.patient_type = $${params.length}`); }
    const base = where.length ? 'WHERE ' + where.join(' AND ') : '';

    // Full filter (adds blood group)
    const fullParams = [...params];
    const fullWhere = [...where];
    if (blood) { fullParams.push(blood); fullWhere.push(`p.blood_group = $${fullParams.length}`); }
    const full = fullWhere.length ? 'WHERE ' + fullWhere.join(' AND ') : '';

    const [totalR, bloodR, statsR, deptR] = await Promise.all([
      pool.query(`SELECT count(*)::int AS n FROM patients p ${full}`, fullParams),
      pool.query(`SELECT p.blood_group AS g, count(*)::int AS n FROM patients p ${base} GROUP BY p.blood_group`, params),
      pool.query(`SELECT count(*)::int AS registered,
                         count(*) FILTER (WHERE created_at >= date_trunc('month', now()))::int AS new_this_month
                  FROM patients`),
      pool.query(`SELECT DISTINCT department FROM patients WHERE department IS NOT NULL ORDER BY 1`),
    ]);

    const total = totalR.rows[0].n;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const wanted = Number.parseInt(String(req.query.page ?? '1'), 10);
    const page = Math.min(Math.max(Number.isNaN(wanted) ? 1 : wanted, 1), pages); // too-big page numbers land on the last page

    const items = await pool.query(
      `${SELECT_PATIENT} ${full} ORDER BY p.id LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
      fullParams,
    );

    const bloodCounts = Object.fromEntries(BLOOD.map((g) => [g, 0]));
    for (const row of bloodR.rows) if (row.g in bloodCounts) bloodCounts[row.g] = row.n;

    res.json({
      items: items.rows,
      total,
      page,
      pages,
      page_size: PAGE_SIZE,
      blood_counts: bloodCounts,
      registered: statsR.rows[0].registered,
      new_this_month: statsR.rows[0].new_this_month,
      departments: deptR.rows.map((r) => r.department),
    });
  } catch (err) {
    fail(res, err);
  }
});

// ---------- DOCUMENT DOWNLOAD (declared before '/:id' routes) ----------
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

router.get('/documents/:docId/file', async (req, res) => {
  try {
    const docId = parseId(req.params.docId);
    if (!docId) return res.status(404).json({ error: 'Document not found' });
    const r = await pool.query('SELECT * FROM documents WHERE id = $1', [docId]);
    const doc = r.rows[0];
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    const file = path.join(UPLOAD_DIR, doc.stored_name); // stored_name is generated by us, never typed by a user
    if (!fs.existsSync(file)) return res.status(404).json({ error: 'The file is missing from the server' });
    res.setHeader('Content-Type', doc.mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const safe = doc.original_name.replace(/[^\w.\- ]/g, '_');
    res.setHeader('Content-Disposition', `attachment; filename="${safe}"`);
    res.sendFile(file);
  } catch (err) {
    fail(res, err);
  }
});

// ---------- ONE PATIENT ----------
router.get('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Patient not found' });
    const p = await getPatient(pool, id);
    if (!p) return res.status(404).json({ error: 'Patient not found' });
    res.json(p);
  } catch (err) {
    fail(res, err);
  }
});

// ---------- ADD (patient code like PT-10489 is made by the database) ----------
router.post('/', async (req, res) => {
  try {
    const v = validate(req.body);
    if (v.error) return res.status(400).json({ error: v.error });
    const { name, age, gender, blood, phone, department } = v.value;
    const r = await pool.query(
      `WITH n AS (SELECT nextval('patients_id_seq') AS id)
       INSERT INTO patients (id, patient_code, name, age, gender, blood_group, phone, department)
       SELECT id, 'PT-' || (10000 + id), $1, $2, $3, $4, $5, $6 FROM n
       RETURNING id`,
      [name, age, gender, blood, phone, department],
    );
    res.status(201).json(await getPatient(pool, r.rows[0].id));
  } catch (err) {
    fail(res, err);
  }
});

// ---------- EDIT ----------
router.put('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Patient not found' });
    const v = validate(req.body);
    if (v.error) return res.status(400).json({ error: v.error });
    const { name, age, gender, blood, phone, department } = v.value;
    const r = await pool.query(
      `UPDATE patients SET name=$1, age=$2, gender=$3, blood_group=$4, phone=$5, department=$6 WHERE id=$7`,
      [name, age, gender, blood, phone, department, id],
    );
    if (r.rowCount === 0) return res.status(404).json({ error: 'Patient not found' });
    res.json(await getPatient(pool, id));
  } catch (err) {
    fail(res, err);
  }
});

// ---------- ADMIT ----------
router.post('/:id/admit', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Patient not found' });
  const ward = String(req.body?.ward ?? '').trim();
  const bed = String(req.body?.bed ?? '').trim();
  const date = req.body?.date;
  if (!ward || ward.length > 50) return res.status(400).json({ error: 'Choose a ward' });
  if (!BED.test(bed)) return res.status(400).json({ error: 'Bed number can use letters, digits and - (up to 10 characters)' });
  if (!validDate(date)) return res.status(400).json({ error: 'Admission date is not valid' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const lock = await client.query('SELECT patient_type FROM patients WHERE id = $1 FOR UPDATE', [id]);
    if (!lock.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Patient not found' }); }
    const open = await client.query('SELECT 1 FROM admissions WHERE patient_id = $1 AND discharged_on IS NULL', [id]);
    if (open.rowCount) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This patient is already admitted' }); }
    const future = await client.query('SELECT $1::date > CURRENT_DATE AS future', [date]);
    if (future.rows[0].future) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Admission date cannot be in the future' }); }
    await client.query('INSERT INTO admissions (patient_id, ward, bed, admitted_on) VALUES ($1,$2,$3,$4)', [id, ward, bed, date]);
    await client.query(`UPDATE patients SET patient_type = 'inpatient' WHERE id = $1`, [id]);
    await client.query('COMMIT');
    res.status(201).json(await getPatient(pool, id));
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    fail(res, err);
  } finally {
    client.release();
  }
});

// ---------- DISCHARGE ----------
router.post('/:id/discharge', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Patient not found' });
  const date = req.body?.date;
  if (!validDate(date)) return res.status(400).json({ error: 'Discharge date is not valid' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const lock = await client.query('SELECT 1 FROM patients WHERE id = $1 FOR UPDATE', [id]);
    if (!lock.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Patient not found' }); }
    const open = await client.query('SELECT id, admitted_on::text AS admitted_on FROM admissions WHERE patient_id = $1 AND discharged_on IS NULL', [id]);
    if (!open.rows[0]) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This patient is not admitted' }); }
    const chk = await client.query('SELECT $1::date > CURRENT_DATE AS future, $1::date < $2::date AS before', [date, open.rows[0].admitted_on]);
    if (chk.rows[0].future) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Discharge date cannot be in the future' }); }
    if (chk.rows[0].before) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Discharge date cannot be before the admission date' }); }
    await client.query('UPDATE admissions SET discharged_on = $1 WHERE id = $2', [date, open.rows[0].id]);
    await client.query(`UPDATE patients SET patient_type = 'outpatient' WHERE id = $1`, [id]);
    await client.query('COMMIT');
    res.json(await getPatient(pool, id));
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    fail(res, err);
  } finally {
    client.release();
  }
});

// ---------- HISTORY: upcoming + past appointments, hospital stays, documents ----------
router.get('/:id/history', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Patient not found' });
    const exists = await pool.query('SELECT 1 FROM patients WHERE id = $1', [id]);
    if (!exists.rowCount) return res.status(404).json({ error: 'Patient not found' });

    const [appts, stays, docs, emr, labs] = await Promise.all([
      pool.query(
        `SELECT a.id, to_char(a.starts_at, 'YYYY-MM-DD') AS date, to_char(a.starts_at, 'HH24:MI') AS time,
                a.status, (a.starts_at >= now() AND a.status <> 'completed') AS upcoming, d.name AS doctor, d.department
         FROM appointments a JOIN doctors d ON d.id = a.doctor_id
         WHERE a.patient_id = $1 AND a.status <> 'cancelled'`, [id]),
      pool.query(`SELECT id, ward, bed, admitted_on::text AS date, discharged_on::text AS discharged_on
                  FROM admissions WHERE patient_id = $1`, [id]),
      pool.query(`SELECT id, doc_type, title, to_char(created_at, 'YYYY-MM-DD') AS date
                  FROM documents WHERE patient_id = $1`, [id]),
      pool.query(`SELECT e.id, e.diagnosis, e.prescription, e.recorded_on::text AS date, d.name AS doctor, d.department
                  FROM emr_records e LEFT JOIN doctors d ON d.id = e.doctor_id WHERE e.patient_id = $1`, [id]),
      pool.query(`SELECT id, test_name, priority, status, to_char(COALESCE(completed_at, collected_at, requested_at), 'YYYY-MM-DD') AS date
                  FROM lab_tests WHERE patient_id = $1`, [id]),
    ]);

    const items = [
      ...appts.rows.map((a) => ({
        key: `a${a.id}`, kind: a.upcoming ? 'upcoming' : 'visit', date: a.date, time: a.time, status: a.status,
        title: a.upcoming ? 'Appointment' : `Visit · ${a.doctor}`,
        subtitle: a.upcoming ? `${a.doctor} · ${a.department}` : a.department,
      })),
      ...stays.rows.map((s) => ({
        key: `s${s.id}`, kind: 'stay', date: s.date, time: null, status: s.discharged_on ? 'discharged' : 'admitted',
        title: `Admitted · ${s.ward}, Bed ${s.bed}`,
        subtitle: s.discharged_on ? `Discharged ${s.discharged_on}` : 'Currently admitted',
      })),
      ...docs.rows.map((d) => ({
        key: `d${d.id}`, kind: 'doc', date: d.date, time: null, status: null, doc_id: d.id,
        title: d.title, subtitle: d.doc_type,
      })),
      ...emr.rows.map((e) => ({
        key: `e${e.id}`, kind: 'treatment', date: e.date, time: null, status: null,
        title: e.diagnosis, subtitle: e.doctor ? `${e.doctor} · ${e.department}` : 'Doctor not recorded', detail: e.prescription,
      })),
      // lab orders still in progress are "Lab"; finished ones are "Tests"
      ...labs.rows.map((l) => ({
        key: `l${l.id}`, kind: l.status === 'completed' ? 'test' : 'lab', date: l.date, time: null, status: l.status,
        title: l.test_name,
        subtitle: `${{ requested: 'Requested', sample_collected: 'Sample collected', completed: 'Completed' }[l.status]} · ${l.priority === 'urgent' ? 'Urgent' : 'Routine'}`,
      })),
    ];
    // upcoming: soonest first; everything else: newest first
    const when = (i) => `${i.date}T${i.time ?? '00:00'}`;
    items.sort((x, y) => {
      if ((x.kind === 'upcoming') !== (y.kind === 'upcoming')) return x.kind === 'upcoming' ? -1 : 1;
      return x.kind === 'upcoming' ? when(x).localeCompare(when(y)) : when(y).localeCompare(when(x));
    });
    const lastVisit = items.find((i) => i.kind === 'visit') || null;
    res.json({ items, last_visit: lastVisit });
  } catch (err) {
    fail(res, err);
  }
});

// ---------- UPLOAD A DOCUMENT (PDF / JPG / PNG, up to 10 MB) ----------
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    // random name + extension chosen from the checked file type, never from what the user called the file
    filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + (FILE_TYPES[file.mimetype] || '')),
  }),
  limits: { fileSize: MAX_FILE, files: 1 },
  fileFilter: (req, file, cb) =>
    FILE_TYPES[file.mimetype] ? cb(null, true) : cb(new Error('Only PDF, JPG or PNG files are allowed')),
});

router.post('/:id/documents', (req, res) => {
  upload.single('file')(req, res, async (uploadErr) => {
    const removeFile = () => req.file && fs.unlink(req.file.path, () => {});
    try {
      if (uploadErr) {
        const msg = uploadErr.code === 'LIMIT_FILE_SIZE' ? 'That file is over 10 MB' : uploadErr.message;
        return res.status(400).json({ error: msg });
      }
      const id = parseId(req.params.id);
      const docType = String(req.body?.doc_type ?? '');
      const title = String(req.body?.title ?? '').trim();
      if (!id) { removeFile(); return res.status(404).json({ error: 'Patient not found' }); }
      if (!req.file) return res.status(400).json({ error: 'Choose a file to upload' });
      if (!DOC_TYPES.includes(docType)) { removeFile(); return res.status(400).json({ error: 'Choose a document type' }); }
      if (!title || title.length > 100) { removeFile(); return res.status(400).json({ error: 'Give the document a title (up to 100 characters)' }); }
      const exists = await pool.query('SELECT 1 FROM patients WHERE id = $1', [id]);
      if (!exists.rowCount) { removeFile(); return res.status(404).json({ error: 'Patient not found' }); }

      // Browsers send file names as latin1; turn them back into proper text
      const original = Buffer.from(req.file.originalname, 'latin1').toString('utf8').slice(0, 255);
      const r = await pool.query(
        `INSERT INTO documents (patient_id, doc_type, title, original_name, stored_name, mime, size_bytes)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, doc_type, title`,
        [id, docType, title, original, req.file.filename, req.file.mimetype, req.file.size],
      );
      res.status(201).json(r.rows[0]);
    } catch (err) {
      removeFile();
      fail(res, err);
    }
  });
});

module.exports = router;
