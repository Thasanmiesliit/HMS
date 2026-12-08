import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import Modal from './Modal'
import { Icon } from './Icon'
import PatientPicker from './PatientPicker'
import type { PickedPatient } from './PatientPicker'
import StatusPill from './StatusPill'
import { api } from '../api'
import type { Appointment, ApptStatus, Availability, Doctor } from '../api'
import { accentFor } from '../lib/departments'
import { todayISO } from '../lib/format'
import { DURATION, NEXT, SLOTS, STATUS_LABEL, dmyDate, isFinal, longDate, time12, toMin } from '../lib/appointments'

type Props = {
  appt: Appointment | null // null = booking a new one
  initialDate: string
  initialPatient?: PickedPatient | null
  initialDoctorId?: number // preselect a doctor (used by the Doctor Profile page)
  onClose: () => void
  onDone: (a: Appointment, what: 'booked' | 'saved' | 'cancelled') => void
}

const STATUS_DOT: Record<ApptStatus, string> = {
  scheduled: '#ffca1a', confirmed: '#4ade80', checked_in: '#38bdf8', in_progress: '#19d3c5', completed: '#9bb2cc', cancelled: '#fb7185',
}

export default function AppointmentModal({ appt, initialDate, initialPatient, initialDoctorId, onClose, onDone }: Props) {
  const editing = appt !== null
  const readOnly = !!appt && isFinal(appt.status)

  const [patient, setPatient] = useState<PickedPatient | null>(
    appt ? { id: appt.patient_id, name: appt.patient_name, patient_code: appt.patient_code } : initialPatient ?? null)
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [docError, setDocError] = useState('')
  const [doctorId, setDoctorId] = useState<string>(appt ? String(appt.doctor_id) : initialDoctorId ? String(initialDoctorId) : '')
  const [date, setDate] = useState(appt?.date ?? initialDate)
  const [time, setTime] = useState(appt?.time ?? '')
  const [status, setStatus] = useState<ApptStatus>(appt?.status ?? 'scheduled')
  const [avail, setAvail] = useState<Availability | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)

  useEffect(() => {
    let stale = false
    api.listDoctors().then((d) => { if (!stale) setDoctors(d) }, (e) => { if (!stale) setDocError(e instanceof Error ? e.message : 'Could not load doctors.') })
    return () => { stale = true }
  }, [])

  // which times are already taken for this doctor / patient / day
  useEffect(() => {
    if (!doctorId || !date) { setAvail(null); return }
    let stale = false
    api.apptAvailability({ doctor_id: Number(doctorId), date, patient_id: patient?.id, exclude: appt?.id }).then(
      (a) => { if (!stale) setAvail(a) }, () => { if (!stale) setAvail(null) })
    return () => { stale = true }
  }, [doctorId, date, patient?.id, appt?.id])

  const today = todayISO()
  const now = new Date()
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const unchangedTime = !!appt && appt.date === date && appt.time === time && String(appt.doctor_id) === doctorId

  const slotState = useMemo(() => {
    return SLOTS.map((s) => {
      const m = toMin(s)
      const busy = avail?.busy.find((b) => toMin(b.time) < m + DURATION && toMin(b.time) + DURATION > m)
      const past = date < today || (date === today && m < nowMin)
      return { s, busy: busy?.who ?? null, past }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avail, date, today])

  const doctor = doctors.find((d) => String(d.id) === doctorId)
  const accent = doctor ? accentFor(doctor.department) : null

  function clear(k: string) { setErrors((e) => (e[k] ? { ...e, [k]: '' } : e)); setServerError('') }

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    if (readOnly) return
    const e: Record<string, string> = {}
    if (!patient) e.patient = 'Choose a patient.'
    if (!doctorId) e.doctor = 'Choose a department and doctor.'
    if (!date) e.date = 'Choose a date.'
    else if (!editing && date < today) e.date = 'Pick today or a later date.'
    if (!time) e.time = 'Choose a time slot.'
    setErrors(e)
    if (Object.keys(e).length || !patient) return
    setSaving(true)
    setServerError('')
    try {
      if (appt) {
        const saved = await api.editAppointment(appt.id, { doctor_id: Number(doctorId), date, time, status })
        onDone(saved, 'saved')
      } else {
        const saved = await api.bookAppointment({ patient_id: patient.id, doctor_id: Number(doctorId), date, time })
        onDone(saved, 'booked')
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  async function doCancel() {
    if (!appt) return
    setSaving(true)
    setServerError('')
    try {
      onDone(await api.setApptStatus(appt.id, 'cancelled'), 'cancelled')
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
      setConfirmCancel(false)
    }
  }

  const heading = readOnly ? 'Appointment' : editing ? 'Edit Appointment' : 'Schedule New Appointment'
  const sub = readOnly ? `This visit is ${STATUS_LABEL[appt!.status].toLowerCase()}` : editing ? 'Reschedule or update this visit' : 'Book a visit for a patient'

  return (
    <Modal title={heading} subtitle={sub} icon={<Icon name={editing ? 'pencil' : 'calplus'} size={22} />}
      tint="linear-gradient(135deg,#0ea5e9,#2563eb)" onClose={onClose} locked={saving}>
      <form className="m-body" onSubmit={submit} noValidate>
        <div className="form">
          <div className="full">
            <span className="lbl" id="ap-pl">{editing ? 'Patient' : 'Patient name'}</span>
            {editing ? (
              <div className="pcard slim" style={{ marginTop: 6 }}>
                <span className="ava g0">{patient ? patient.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() : '?'}</span>
                <div><b>{patient?.name}</b><small>#{patient?.patient_code}</small></div>
                <StatusPill status={appt!.status} />
              </div>
            ) : (
              <div style={{ marginTop: 6 }}>
                <PatientPicker value={patient} onChange={(p) => { setPatient(p); clear('patient'); setTime('') }}
                  invalid={!!errors.patient} errorId={errors.patient ? 'ap-pe' : undefined} autoFocus />
              </div>
            )}
            {errors.patient && <p className="fe" id="ap-pe">{errors.patient}</p>}
          </div>

          <div className="full">
            <label htmlFor="ap-doc">{editing ? 'Department and doctor' : 'Select department & doctor'}</label>
            <span className="dsel">
              {accent && <i style={{ background: accent.label }} aria-hidden="true" />}
              <select id="ap-doc" value={doctorId} disabled={readOnly} className={accent ? 'dot' : ''}
                onChange={(e) => { setDoctorId(e.target.value); clear('doctor'); setTime('') }}
                aria-invalid={!!errors.doctor} aria-describedby={errors.doctor ? 'ap-de' : undefined}>
                <option value="">Select…</option>
                {doctors.map((d) => <option key={d.id} value={d.id}>{d.department} - {d.name}</option>)}
              </select>
              <Icon name="chev" size={16} />
            </span>
            {errors.doctor && <p className="fe" id="ap-de">{errors.doctor}</p>}
            {docError && <p className="fe">{docError}</p>}
          </div>

          <div>
            <label htmlFor="ap-date">Date</label>
            <input id="ap-date" type="date" value={date} min={editing ? undefined : today} disabled={readOnly}
              onChange={(e) => { setDate(e.target.value); clear('date'); setTime('') }}
              aria-invalid={!!errors.date} aria-describedby={errors.date ? 'ap-dae' : undefined} />
            {errors.date && <p className="fe" id="ap-dae">{errors.date}</p>}
          </div>
          <div>
            <label htmlFor="ap-time">Time slot</label>
            <span className="dsel">
              <select id="ap-time" value={time} disabled={readOnly || !doctorId || !date}
                onChange={(e) => { setTime(e.target.value); clear('time') }}
                aria-invalid={!!errors.time} aria-describedby={errors.time ? 'ap-te' : undefined}>
                <option value="">{doctorId ? 'Select a time…' : 'Pick a doctor first'}</option>
                {slotState.map(({ s, busy, past }) => {
                  const keep = unchangedTime && s === appt?.time
                  const off = !keep && (!!busy || past)
                  return (
                    <option key={s} value={s} disabled={off}>
                      {time12(s)}{busy === 'doctor' ? ' (doctor booked)' : busy === 'patient' ? ' (patient busy)' : past && !keep ? ' (passed)' : ''}
                    </option>
                  )
                })}
              </select>
              <Icon name="chev" size={16} />
            </span>
            {errors.time && <p className="fe" id="ap-te">{errors.time}</p>}
          </div>

          {editing && (
            <div className="full">
              <label htmlFor="ap-st">Status</label>
              <span className="dsel">
                <i style={{ background: STATUS_DOT[status] }} aria-hidden="true" />
                <select id="ap-st" className="dot" value={status} disabled={readOnly} onChange={(e) => setStatus(e.target.value as ApptStatus)}>
                  {[appt!.status, ...NEXT[appt!.status]].map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
                <Icon name="chev" size={16} />
              </span>
            </div>
          )}
        </div>

        {editing ? (
          <div className="booked-box">Currently booked: <b>{dmyDate(appt!.date)} · {time12(appt!.time)}</b></div>
        ) : (
          <div className="note-box" aria-live="polite">
            <b>{date && time ? `${longDate(date).toUpperCase().replace(',', '')} · ${time12(time)}` : 'Pick a doctor, date and time'}</b>
            {doctor && patient ? `${doctor.department} - ${doctor.name} · ${patient.name}` : 'The booking summary shows here.'}
          </div>
        )}

        {serverError && <p className="form-err" role="alert">{serverError}</p>}

        {readOnly ? (
          <div className="m-foot"><button type="button" className="btn ghost-b" onClick={onClose}>Close</button></div>
        ) : confirmCancel ? (
          <div className="m-foot">
            <p className="ask">Cancel this appointment? This can’t be undone.</p>
            <button type="button" className="btn ghost-b" onClick={() => setConfirmCancel(false)} disabled={saving}>Keep it</button>
            <button type="button" className="btn danger" onClick={doCancel} disabled={saving}>{saving ? 'Cancelling…' : 'Yes, cancel it'}</button>
          </div>
        ) : (
          <div className="m-foot">
            {editing && NEXT[appt!.status].includes('cancelled') && (
              <button type="button" className="btn danger" style={{ marginRight: 'auto' }} onClick={() => setConfirmCancel(true)} disabled={saving}>Cancel Appointment</button>
            )}
            <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>{editing ? 'Discard' : 'Cancel'}</button>
            <button type="submit" className="btn primary" disabled={saving}>
              <Icon name="check" />{saving ? 'Saving…' : editing ? 'Save Changes' : 'Confirm'}
            </button>
          </div>
        )}
      </form>
    </Modal>
  )
}
