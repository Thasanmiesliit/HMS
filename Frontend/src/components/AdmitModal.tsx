import { useState } from 'react'
import type { FormEvent } from 'react'
import Modal from './Modal'
import { Icon } from './Icon'
import { DEPARTMENTS, WARDS } from '../lib/departments'
import { todayISO } from '../lib/format'
import type { Patient } from '../api'

type Props = { patient: Patient; onClose: () => void; onSave: (v: { ward: string; bed: string; date: string }) => Promise<void> }

export default function AdmitModal({ patient, onClose, onSave }: Props) {
  const [ward, setWard] = useState(patient.department ?? DEPARTMENTS[0])
  const [bed, setBed] = useState('')
  const [date, setDate] = useState(todayISO())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    const e: Record<string, string> = {}
    if (!/^[A-Za-z0-9-]{1,10}$/.test(bed.trim())) e.bed = 'Enter a bed number like 12.'
    if (!date) e.date = 'Choose the admission date.'
    else if (date > todayISO()) e.date = 'The date can’t be in the future.'
    setErrors(e)
    if (Object.keys(e).length) return
    setSaving(true)
    setServerError('')
    try {
      await onSave({ ward, bed: bed.trim(), date })
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  return (
    <Modal title="Admit Patient" subtitle="Record a hospital admission" icon={<Icon name="bed" size={22} />}
      tint="linear-gradient(135deg,#a78bfa,#7c3aed)" onClose={onClose} locked={saving} small>
      <form className="m-body" onSubmit={submit} noValidate>
        <div className="form">
          <div className="full">
            <span className="lbl">Patient</span>
            <div className="ro">{patient.name} (#{patient.patient_code})</div>
          </div>
          <div>
            <label htmlFor="a-ward">Ward</label>
            <select id="a-ward" value={ward} onChange={(e) => setWard(e.target.value)} autoFocus>
              {WARDS.map((d) => <option key={d}>{d}</option>)}
              {!WARDS.includes(ward) && <option>{ward}</option>}
            </select>
          </div>
          <div>
            <label htmlFor="a-bed">Bed number</label>
            <input id="a-bed" value={bed} onChange={(e) => { setBed(e.target.value); setErrors((x) => ({ ...x, bed: '' })) }} placeholder="e.g. 12" autoComplete="off"
              aria-invalid={!!errors.bed} aria-describedby={errors.bed ? 'a-bed-e' : undefined} />
            {errors.bed && <p className="fe" id="a-bed-e">{errors.bed}</p>}
          </div>
          <div className="full">
            <label htmlFor="a-date">Admission date</label>
            <input id="a-date" type="date" value={date} max={todayISO()} onChange={(e) => { setDate(e.target.value); setErrors((x) => ({ ...x, date: '' })) }}
              aria-invalid={!!errors.date} aria-describedby={errors.date ? 'a-date-e' : undefined} />
            {errors.date && <p className="fe" id="a-date-e">{errors.date}</p>}
          </div>
        </div>
        <div className="note-box">
          <b>{patient.name} · {ward}{bed.trim() ? ` · Bed ${bed.trim()}` : ''}</b>
          Patient type will change to Inpatient.
        </div>
        {serverError && <p className="form-err" role="alert">{serverError}</p>}
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving}><Icon name="check" />{saving ? 'Admitting…' : 'Admit Patient'}</button>
        </div>
      </form>
    </Modal>
  )
}
