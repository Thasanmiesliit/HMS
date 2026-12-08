import { useState } from 'react'
import type { FormEvent } from 'react'
import Modal from './Modal'
import { Icon } from './Icon'
import { daysBetween, slashDate, todayISO } from '../lib/format'
import type { Patient } from '../api'

type Props = { patient: Patient; onClose: () => void; onSave: (date: string) => Promise<void> }

export default function DischargeModal({ patient, onClose, onSave }: Props) {
  const stay = patient.admission
  const [date, setDate] = useState(todayISO())
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  if (!stay) return null

  const days = date ? daysBetween(stay.admitted_on, date) : null

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    if (!stay) return
    if (!date) return setError('Choose the discharge date.')
    if (date > todayISO()) return setError('The date can’t be in the future.')
    if (date < stay.admitted_on) return setError('Discharge can’t be before the admission date.')
    setSaving(true)
    setError('')
    try {
      await onSave(date)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  return (
    <Modal title="Discharge Patient" subtitle="End this patient’s stay" icon={<Icon name="exit" size={22} />}
      tint="linear-gradient(135deg,#fbbf24,#f97316)" onClose={onClose} locked={saving} small>
      <form className="m-body" onSubmit={submit} noValidate>
        <div className="pcard slim">
          <div>
            <b>{patient.name}</b>
            <small>{stay.ward} · Bed {stay.bed}</small>
            <small>Admitted {slashDate(stay.admitted_on)}</small>
          </div>
          <span className="tb inpatient"><i />Inpatient</span>
        </div>
        <div className="form" style={{ marginTop: 16 }}>
          <div className="full">
            <label htmlFor="x-date">Discharge date</label>
            <input id="x-date" type="date" value={date} min={stay.admitted_on} max={todayISO()} onChange={(e) => setDate(e.target.value)}
              autoFocus aria-invalid={!!error} aria-describedby={error ? 'x-err' : undefined} />
          </div>
        </div>
        {days !== null && days >= 0 && (
          <div className="note-box">
            <b>Length of stay: {days === 0 ? 'same day' : `${days} ${days === 1 ? 'day' : 'days'}`}</b>
            Patient type will change to Outpatient. The stay can then be billed in Billing &amp; Payments.
          </div>
        )}
        {error && <p className="form-err" id="x-err" role="alert">{error}</p>}
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving}><Icon name="check" />{saving ? 'Discharging…' : 'Discharge Patient'}</button>
        </div>
      </form>
    </Modal>
  )
}
