// Top-bar search: one box that looks in patients, the team, appointments, medicines, lab tests, medical records and invoices.
// Only the parts the signed-in role may open are searched (same lists as lib/access.js). Mounted as /api/search.
const express = require('express');
const pool = require('../db');
const { READ } = require('../lib/access');
const { fail } = require('../lib/people');

const router = express.Router();
const rows = async (sql, params) => (await pool.query(sql, params)).rows;
const like = (q) => '%' + q.replace(/[\\%_]/g, (c) => '\\' + c) + '%';   // typed % and _ are searched literally

router.get('/', async (req, res) => {
  try {
    const q = String(req.query.q ?? '').trim().slice(0, 60);
    if (q.length < 2) return res.json({ q, groups: [] });
    const role = req.user.role;
    const can = (mod) => READ[mod].includes(role);
    const p = [like(q)];
    const groups = [];
    const add = (key, label, items) => { if (items.length) groups.push({ key, label, items }); };

    const [patients, doctors, staff, appts, meds, labs, emr, invs] = await Promise.all([
      rows(`SELECT id, name, patient_code, department, phone FROM patients
            WHERE name ILIKE $1 OR patient_code ILIKE $1 OR phone ILIKE $1 ORDER BY name LIMIT 5`, p),
      rows(`SELECT id, name, title, department FROM doctors WHERE name ILIKE $1 OR department ILIKE $1 OR title ILIKE $1 ORDER BY name LIMIT 4`, p),
      rows(`SELECT id, name, title, department, kind FROM staff WHERE name ILIKE $1 OR department ILIKE $1 OR title ILIKE $1 ORDER BY name LIMIT 4`, p),
      rows(`SELECT a.id, p.name AS patient, d.name AS doctor, to_char(a.starts_at, 'DD/MM/YYYY HH24:MI') AS at, to_char(a.starts_at, 'YYYY-MM-DD') AS day, a.status
            FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN doctors d ON d.id = a.doctor_id
            WHERE p.name ILIKE $1 OR d.name ILIKE $1 ORDER BY abs(a.starts_at::date - CURRENT_DATE), a.starts_at LIMIT 4`, p),
      can('pharmacy') ? rows(`SELECT id, name, strength, category, stock FROM medicines WHERE name ILIKE $1 OR category ILIKE $1 ORDER BY name LIMIT 4`, p) : [],
      can('lab') ? rows(`SELECT t.id, t.patient_id, t.test_name, t.status, p.name AS patient FROM lab_tests t JOIN patients p ON p.id = t.patient_id
                         WHERE t.test_name ILIKE $1 OR p.name ILIKE $1 ORDER BY t.id DESC LIMIT 4`, p) : [],
      can('emr') ? rows(`SELECT r.id, r.patient_id, r.diagnosis, to_char(r.recorded_on, 'DD/MM/YYYY') AS day, p.name AS patient FROM emr_records r JOIN patients p ON p.id = r.patient_id
                         WHERE r.diagnosis ILIKE $1 OR r.prescription ILIKE $1 ORDER BY r.recorded_on DESC, r.id DESC LIMIT 4`, p) : [],
      can('billing') ? rows(`SELECT i.id, 'INV-' || i.id AS code, p.name AS patient, i.total::float8 AS total FROM invoices i JOIN patients p ON p.id = i.patient_id
                             WHERE ('INV-' || i.id) ILIKE $1 OR p.name ILIKE $1 ORDER BY i.id DESC LIMIT 4`, p) : [],
    ]);

    add('patients', 'Patients', patients.map((r) => ({ id: `p${r.id}`, kind: 'patient', title: r.name, sub: [`#${r.patient_code}`, r.department, r.phone].filter(Boolean).join(' · '), to: `/patients?open=${r.id}` })));
    add('team', 'Doctors & staff', [
      ...doctors.map((r) => ({ id: `d${r.id}`, kind: 'doctor', title: r.name, sub: [r.title, r.department].filter(Boolean).join(' · '), to: `/doctors/${r.id}` })),
      ...staff.map((r) => ({ id: `s${r.id}`, kind: 'staff', title: r.name, sub: [r.title || r.kind, r.department].filter(Boolean).join(' · '), to: '/doctors?tab=staff' })),
    ]);
    add('appointments', 'Appointments', appts.map((r) => ({ id: `a${r.id}`, kind: 'appointment', title: `${r.patient} with ${r.doctor}`, sub: `${r.at} · ${r.status.replace('_', ' ')}`, to: `/appointments/all?date=${r.day}` })));
    add('emr', 'Medical records', emr.map((r) => ({ id: `e${r.id}`, kind: 'emr', title: r.diagnosis.length > 60 ? r.diagnosis.slice(0, 59) + '…' : r.diagnosis, sub: `${r.patient} · ${r.day}`, to: `/emr?patient=${r.patient_id}` })));
    add('lab', 'Lab tests', labs.map((r) => ({ id: `l${r.id}`, kind: 'lab', title: r.test_name, sub: `${r.patient} · ${r.status.replace('_', ' ')}`, to: `/emr?patient=${r.patient_id}` })));
    add('pharmacy', 'Pharmacy', meds.map((r) => ({ id: `m${r.id}`, kind: 'medicine', title: `${r.name}${r.strength ? ' ' + r.strength : ''}`, sub: `${r.category} · ${r.stock} in stock`, to: `/pharmacy?q=${encodeURIComponent(r.name)}` })));
    add('billing', 'Invoices', invs.map((r) => ({ id: `i${r.id}`, kind: 'invoice', title: `#${r.code}`, sub: `${r.patient} · Rs. ${r.total.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, to: `/billing?q=${encodeURIComponent(r.code)}` })));
    res.json({ q, groups });
  } catch (e) { fail(res, e); }
});

module.exports = router;
