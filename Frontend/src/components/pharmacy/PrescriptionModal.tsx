import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import Modal from '../Modal'
import { Icon } from '../Icon'
import PatientPicker from '../PatientPicker'
import type { PickedPatient } from '../PatientPicker'
import { api } from '../../api'
import type { Medicine, RxLatest } from '../../api'
import { num, rs, wholeNum } from '../../lib/pharmacy'

type Props = { onClose: () => void; onSaved: (text: string) => void }

export default function PrescriptionModal({ onClose, onSaved }: Props) {
  const [patient, setPatient] = useState<PickedPatient | null>(null)
  const [rx, setRx] = useState<RxLatest>(null)
  const [meds, setMeds] = useState<Medicine[] | null>(null)
  const [medId, setMedId] = useState('')
  const [qty, setQty] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)
  const clear = (k: string) => setErrors((x) => ({ ...x, [k]: '' }))

  useEffect(() => { api.availableMedicines().then(setMeds, () => setServerError("Couldn't load the medicine list.")) }, [])
  useEffect(() => {
    setRx(null)
    if (patient) api.latestRx(patient.id).then(setRx, () => setRx(null))
  }, [patient])

  const med = meds?.find((x) => String(x.id) === medId) ?? null
  const n = wholeNum(qty) ?? 0

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    const e: Record<string, string> = {}
    const q = wholeNum(qty)
    if (!patient) e.patient = 'Choose a patient.'
    if (!med) e.med = 'Choose the medicine to dispense.'
    if (q === null || q < 1) e.qty = 'Enter a whole number of at least 1.'
    else if (med && q > med.stock) e.qty = `Only ${num(med.stock)} units are in stock.`
    setErrors(e)
    if (Object.keys(e).length || !patient || !med || q === null) return
    setSaving(true)
    setServerError('')
    try {
      const r = await api.dispense({ patient_id: patient.id, medicine_id: med.id, quantity: q })
      onSaved(`${q} × ${r.medicine.name} ${r.medicine.strength} dispensed to ${r.patient} · ${rs(r.dispense.total)} added to the bill`)
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  return (
    <Modal title="Process Prescription" subtitle="Dispense medicine to a patient" icon={<Icon name="file" size={22} />}
      tint="linear-gradient(135deg, #a78bfa, #7c5cf0)" onClose={onClose} locked={saving}>
      <form className="m-body" onSubmit={submit} noValidate>
        <div className="form">
          <div className="full">
            <span className="lbl" id="px-p">Prescription for</span>
            <PatientPicker value={patient} onChange={(p) => { setPatient(p); clear('patient') }} invalid={!!errors.patient} errorId="px-pe" autoFocus />
            {errors.patient && <p className="fe" id="px-pe">{errors.patient}</p>}
          </div>
          {patient && (
            <div className="full ph-rx">
              <span className="ph-rxtag">Rx</span>
              {rx
                ? <p><b>Latest prescription</b>{rx.doctor ? ` · ${rx.doctor}` : ''}<br />{rx.prescription}</p>
                : <p><b>No prescription on file</b><br />Nothing was written in this patient’s EMR yet. You can still choose a medicine.</p>}
            </div>
          )}
          <div className="full">
            <label htmlFor="px-med">Medicine</label>
            <select id="px-med" value={medId} disabled={!meds} aria-invalid={!!errors.med} aria-describedby={errors.med ? 'px-me' : undefined}
              onChange={(e) => { setMedId(e.target.value); clear('med'); clear('qty') }}>
              <option value="">{meds ? (meds.length ? 'Choose a medicine…' : 'Nothing is in stock') : 'Loading…'}</option>
              {meds?.map((x) => <option key={x.id} value={x.id}>{x.name} {x.strength} — {num(x.stock)} in stock</option>)}
            </select>
            {errors.med && <p className="fe" id="px-me">{errors.med}</p>}
          </div>
          {med && (
            <div className="full ph-rxbox">
              <div className="ph-rxhead"><b><span className="ph-rxtag">Rx</span>{med.name} {med.strength}</b><span className="ph-pill ok"><i />{num(med.stock)} in stock</span></div>
              <div className="unit-field">
                <label htmlFor="px-qty">Quantity to dispense</label>
                <input id="px-qty" inputMode="numeric" value={qty} placeholder="e.g. 14" autoComplete="off"
                  onChange={(e) => { setQty(e.target.value); clear('qty') }} aria-invalid={!!errors.qty} aria-describedby={errors.qty ? 'px-qe' : undefined} />
                <span>units</span>
                {errors.qty && <p className="fe" id="px-qe">{errors.qty}</p>}
              </div>
            </div>
          )}
        </div>
        {med && (
          <div className="note-box">
            <b>Total: {rs(n * med.unit_price)}</b>
            <span>{num(n)} × {rs(med.unit_price)} · added to {patient ? `${patient.name}’s` : 'the patient’s'} bill · stock after: {num(Math.max(med.stock - n, 0))} units</span>
          </div>
        )}
        {serverError && <p className="form-err" role="alert">{serverError}</p>}
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving || !meds}><Icon name="check" size={16} />{saving ? 'Dispensing…' : 'Dispense & Add to Bill'}</button>
        </div>
      </form>
    </Modal>
  )
}
