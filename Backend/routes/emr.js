// Electronic medical records: write a diagnosis + prescription for a patient.
// (Past records show up in the patient's history: GET /api/patients/:id/history.)
// Mounted in server.js as:  app.use('/api/emr', require('./routes/emr'));
const express = require('express');
const pool = require('../db');
const { parseId, fail } = require('../lib/people');

const router = express.Router();

// Which doctor to pre-select: the doctor of this patient's latest visit (today or earlier)
router.get('/context/:patientId', async (req, res) => {
  const pid = parseId(req.params.patientId);
  if (pid === null) return res.status(404).json({ error: 'Patient not found' });
  try {
    const r = await pool.query(
      `SELECT a.doctor_id FROM appointments a
       WHERE a.patient_id = $1 AND a.status <> 'cancelled' AND a.starts_at < now() + interval '1 day'
       ORDER BY a.starts_at DESC LIMIT 1`, [pid]);
    res.json({ doctor_id: r.rows[0]?.doctor_id ?? null });
  } catch (err) {
    fail(res, err);
  }
});

router.post('/', async (req, res) => {
  const b = req.body || {};
  const pid = parseId(b.patient_id);
  const did = b.doctor_id == null || b.doctor_id === '' ? null : parseId(b.doctor_id);
  const diagnosis = String(b.diagnosis ?? '').trim();
  const prescription = b.prescription == null ? '' : String(b.prescription).trim();
  if (pid === null) return res.status(400).json({ error: 'Choose a patient' });
  if (b.doctor_id != null && b.doctor_id !== '' && did === null) return res.status(400).json({ error: 'Doctor is not valid' });
  if (diagnosis.length < 3) return res.status(400).json({ error: 'Write the diagnosis or clinical notes (at least 3 characters)' });
  if (diagnosis.length > 2000) return res.status(400).json({ error: 'Diagnosis can be at most 2000 characters' });
  if (prescription.length > 2000) return res.status(400).json({ error: 'Prescription can be at most 2000 characters' });
  try {
    if (!(await pool.query('SELECT 1 FROM patients WHERE id = $1', [pid])).rowCount) return res.status(404).json({ error: 'Patient not found' });
    if (did !== null && !(await pool.query('SELECT 1 FROM doctors WHERE id = $1', [did])).rowCount) return res.status(404).json({ error: 'Doctor not found' });
    const ins = await pool.query(
      `INSERT INTO emr_records (patient_id, doctor_id, diagnosis, prescription) VALUES ($1, $2, $3, $4)
       RETURNING id, patient_id, doctor_id, diagnosis, prescription, recorded_on::text AS recorded_on`,
      [pid, did, diagnosis, prescription || null]);
    res.status(201).json(ins.rows[0]);
  } catch (err) {
    fail(res, err);
  }
});

module.exports = router;
