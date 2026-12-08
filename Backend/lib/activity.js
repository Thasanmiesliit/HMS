// Records "who did what" for every change a signed-in user makes, so no route has to remember to.
// It waits until the request has finished and only writes a line when the request succeeded.
const pool = require('../db');
const audit = require('./audit');

const one = async (sql, p) => (await pool.query(sql, [p])).rows[0] || null;
const pat = async (id) => { const r = await one(`SELECT name, patient_code FROM patients WHERE id = $1`, id); return r ? `${r.name} (#${r.patient_code})` : null; };
const med = async (id) => (await one(`SELECT name FROM medicines WHERE id = $1`, id))?.name || null;
const staffName = async (kind, id) => (await one(`SELECT name FROM ${kind === 'doctor' ? 'doctors' : 'staff'} WHERE id = $1`, id))?.name || null;
const appt = async (id) => {
  const r = await one(`SELECT p.name, to_char(a.starts_at, 'HH12:MI AM') AS t FROM appointments a JOIN patients p ON p.id = a.patient_id WHERE a.id = $1`, id);
  return r ? `${r.name} · ${r.t}` : null;
};
const lab = async (id) => {
  const r = await one(`SELECT l.test_name, p.name FROM lab_tests l JOIN patients p ON p.id = l.patient_id WHERE l.id = $1`, id);
  return r ? `${r.test_name} · ${r.name}` : null;
};
const inv = async (id) => {
  const r = await one(`SELECT i.id, p.name FROM invoices i JOIN patients p ON p.id = i.patient_id WHERE i.id = $1`, id);
  return r ? `Invoice #${r.id} · ${r.name}` : null;
};
const id = (req) => Number(req.params.id);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
const money = (v) => (num(v) == null ? '' : `Rs. ${num(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

// "METHOD /api/<router>/<route>"  ->  { action, record(req) }.   Passwords are never read or stored.
const RULES = {
  'GET /api/patients/:id':            ['viewed_patient_record', (r) => pat(id(r))],
  'POST /api/patients':               ['registered_patient',    async (r) => r.body?.name],
  'PUT /api/patients/:id':            ['updated_patient',       (r) => pat(id(r))],
  'POST /api/patients/:id/admit':     ['admitted_patient',      async (r) => `${await pat(id(r))} · ${r.body?.ward ?? ''}`],
  'POST /api/patients/:id/discharge': ['discharged_patient',    (r) => pat(id(r))],
  'POST /api/patients/:id/documents': ['uploaded_document',     async (r) => `${r.body?.title ?? 'Document'} · ${await pat(id(r))}`],
  'POST /api/appointments':           ['booked_appointment',    (r) => pat(num(r.body?.patient_id))],
  'PUT /api/appointments/:id':        ['rescheduled_appointment', (r) => appt(id(r))],
  'PATCH /api/appointments/:id/status': ['updated_appointment', async (r) => `${await appt(id(r))} → ${String(r.body?.status ?? '').replace('_', ' ')}`],
  'POST /api/doctors':                ['added_team_member',     async (r) => r.body?.name],
  'PUT /api/doctors/:id':             ['updated_team_member',   (r) => staffName('doctor', id(r))],
  'DELETE /api/doctors/:id':          ['removed_team_member',   (r) => staffName('doctor', id(r))],
  'POST /api/doctors/:id/password':   ['reset_password',        (r) => staffName('doctor', id(r))],
  'POST /api/staff':                  ['added_team_member',     async (r) => r.body?.name],
  'PUT /api/staff/:id':               ['updated_team_member',   (r) => staffName('staff', id(r))],
  'DELETE /api/staff/:id':            ['removed_team_member',   (r) => staffName('staff', id(r))],
  'POST /api/staff/:id/password':     ['reset_password',        (r) => staffName('staff', id(r))],
  'POST /api/attendance/mark':        ['marked_attendance',     async (r) => `${await staffName(r.body?.kind, num(r.body?.id))} · ${String(r.body?.action ?? '').replace('_', ' ')}`],
  'POST /api/leave':                  ['requested_leave',       async (r) => `${await staffName(r.body?.person_kind, num(r.body?.person_id))} · ${r.body?.leave_type ?? ''}`],
  'PATCH /api/leave/:id/status':      ['reviewed_leave',        async (r) => `Request #${id(r)} → ${r.body?.status ?? ''}`],
  'POST /api/emr':                    ['saved_emr',             (r) => pat(num(r.body?.patient_id))],
  'POST /api/lab':                    ['ordered_lab_test',      async (r) => `${r.body?.test ?? ''} · ${await pat(num(r.body?.patient_id))}`],
  'PATCH /api/lab/:id/collect':       ['collected_sample',      (r) => lab(id(r))],
  'PATCH /api/lab/:id/result':        ['entered_lab_result',    (r) => lab(id(r))],
  'POST /api/pharmacy':               ['added_medicine',        async (r) => r.body?.name],
  'POST /api/pharmacy/:id/restock':   ['restocked_medicine',    async (r) => `${await med(id(r))} · ${num(r.body?.units) ?? ''} units`],
  'POST /api/pharmacy/:id/order':     ['ordered_stock',         async (r) => `${await med(id(r))} · ${num(r.body?.quantity) ?? ''} units`],
  'POST /api/pharmacy/:id/dispose':   ['disposed_stock',        async (r) => `${await med(id(r))} · ${num(r.body?.units) ?? ''} units`],
  'POST /api/pharmacy/dispense':      ['dispensed_medicine',    async (r) => `${await med(num(r.body?.medicine_id))} · ${await pat(num(r.body?.patient_id))}`],
  'POST /api/billing':                ['created_invoice',       (r) => pat(num(r.body?.patient_id))],
  'POST /api/billing/:id/pay':        ['recorded_payment',      async (r) => `${await inv(id(r))} · ${money(r.body?.amount)}`],
};

// Must run after requireAuth. For a delete the row is gone by the time the response ends,
// so its name is read first and awaited at the end.
function activity(req, res, next) {
  let early = null;
  if (req.method === 'DELETE') {
    const m = /^\/api\/(doctors|staff)\/(\d+)$/.exec(req.originalUrl.split('?')[0]);
    if (m) early = staffName(m[1] === 'doctors' ? 'doctor' : 'staff', Number(m[2])).catch(() => null);
  }
  res.on('finish', async () => {
    try {
      if (res.statusCode >= 400 || !req.route) return;
      const rule = RULES[`${req.method} ${req.baseUrl}${req.route.path === '/' ? '' : req.route.path}`];
      if (!rule) return;
      const record = early ? await early : await rule[1](req).catch(() => null);
      // Opening the same patient again and again (page refresh) is one event, not twenty
      if (req.method === 'GET') {
        const dup = await pool.query(
          `SELECT 1 FROM audit_log WHERE action = $1 AND actor_id = $2 AND actor_kind = $3 AND record IS NOT DISTINCT FROM $4 AND at > NOW() - INTERVAL '10 minutes' LIMIT 1`,
          [rule[0], req.user.id, req.user.kind, record]);
        if (dup.rowCount) return;
      }
      await audit(req, rule[0], null, req.user, record);
    } catch (err) { console.error('activity failed:', err.message); }
  });
  next();
}
module.exports = activity;
