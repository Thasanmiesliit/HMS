import { useState } from 'react'
import type { FormEvent } from 'react'
import Modal from '../Modal'
import { Icon } from '../Icon'
import PatientPicker from '../PatientPicker'
import type { PickedPatient } from '../PatientPicker'
import { api } from '../../api'
import type { LabCatalog, LabPriority, LabTest } from '../../api'

type Props = { catalog: LabCatalog | null; initialPatient: PickedPatient | null; onClose: () => void; onSaved: (t: LabTest) => void }

export default function RequestLabModal({ catalog, initialPatient, onClose, onSaved }: Props) {
  const [patient, setPatient] = useState<PickedPatient | null>(initialPatient)
  const [test, setTest] = useState(catalog?.tests[0]?.name ?? '')
  const [priority, setPriority] = useState<LabPriority>('routine')
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    const e: Record<string, string> = {}
    if (!patient) e.patient = 'Choose a patient.'
    if (!test) e.test = 'Choose a test.'
    setErrors(e)
    if (Object.keys(e).length || !patient) return
    setSaving(true)
    setServerError('')
    try {
      onSaved(await api.requestLab({ patient_id: patient.id, test, priority, notes: notes.trim() }))
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  return (
    <Modal title="Request Lab Test" subtitle="Send a test request to the laboratory" icon={<Icon name="flask" size={22} />}
      tint="linear-gradient(135deg, #1fb5f0, #3b6ff0)" onClose={onClose} locked={saving}>
      <form className="m-body" onSubmit={submit} noValidate>
        <div className="form">
          <div className="full">
            <span className="lbl" id="rl-p">Patient</span>
            <PatientPicker value={patient} onChange={(p) => { setPatient(p); setErrors((x) => ({ ...x, patient: '' })) }} invalid={!!errors.patient} errorId="rl-pe" autoFocus={!initialPatient} />
            {errors.patient && <p className="fe" id="rl-pe">{errors.patient}</p>}
          </div>
          <div className="full">
            <label htmlFor="rl-test">Test</label>
            <select id="rl-test" value={test} onChange={(e) => setTest(e.target.value)} aria-invalid={!!errors.test}>
              {!catalog && <option value="">Loading…</option>}
              {catalog?.tests.map((t) => <option key={t.name}>{t.name}</option>)}
            </select>
            {errors.test && <p className="fe">{errors.test}</p>}
          </div>
          <div className="full">
            <span className="lbl" id="rl-pr">Priority</span>
            <div className="segr two" role="radiogroup" aria-labelledby="rl-pr">
              {(['routine', 'urgent'] as LabPriority[]).map((p) => (
                <label key={p}>
                  <input type="radio" name="priority" className="sr-only" checked={priority === p} onChange={() => setPriority(p)} />
                  <span>{p === 'routine' ? 'Routine' : 'Urgent'}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="full">
            <label htmlFor="rl-notes">Notes for the lab (optional)</label>
            <textarea id="rl-notes" rows={3} maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. fasting sample required" />
          </div>
        </div>
        {patient && test && (
          <div className="note-box"><b>{test.toUpperCase()} · {patient.name.toUpperCase()} · {priority.toUpperCase()}</b><span>Status will be set to Requested</span></div>
        )}
        {serverError && <p className="form-err" role="alert">{serverError}</p>}
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving || !catalog}><Icon name="send" size={16} />{saving ? 'Sending…' : 'Send Request'}</button>
        </div>
      </form>
    </Modal>
  )
}
