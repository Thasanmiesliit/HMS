import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import Modal from '../Modal'
import { Icon } from '../Icon'
import { TestHead } from './LabBits'
import { api } from '../../api'
import type { LabCatalog, LabTest } from '../../api'
import { nowHHMM } from '../../lib/lab'

type Props = { test: LabTest; catalog: LabCatalog | null; onClose: () => void; onSaved: (t: LabTest) => void }

export default function CollectSampleModal({ test, catalog, onClose, onSaved }: Props) {
  const [type, setType] = useState('Blood')
  const [by, setBy] = useState('')
  const [time, setTime] = useState(nowHHMM())
  const [nurses, setNurses] = useState<string[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  // suggest nurse names while typing (optional: typing any name works too)
  useEffect(() => {
    api.listStaff().then((r) => setNurses(r.items.filter((s) => s.kind === 'nurse').map((s) => s.name)), () => {})
  }, [])

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    const e: Record<string, string> = {}
    if (by.trim().length < 2) e.by = 'Enter who collected the sample.'
    if (!time) e.time = 'Enter the time collected.'
    setErrors(e)
    if (Object.keys(e).length) return
    setSaving(true)
    setServerError('')
    try {
      onSaved(await api.collectSample(test.id, { sample_type: type, collected_by: by.trim(), time }))
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  return (
    <Modal title="Collect Sample" subtitle="Record the sample collection" icon={<Icon name="drop" size={22} />}
      tint="linear-gradient(135deg, #ff9827, #ffbe23)" onClose={onClose} locked={saving}>
      <form className="m-body" onSubmit={submit} noValidate>
        <TestHead test={test} />
        <div className="form" style={{ marginTop: 16 }}>
          <div className="full">
            <label htmlFor="cs-type">Sample type</label>
            <select id="cs-type" value={type} onChange={(e) => setType(e.target.value)}>
              {(catalog?.sample_types ?? ['Blood']).map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="cs-by">Collected by</label>
            <input id="cs-by" list="cs-nurses" value={by} maxLength={60} autoFocus placeholder="e.g. Nurse name" autoComplete="off"
              onChange={(e) => { setBy(e.target.value); setErrors((x) => ({ ...x, by: '' })) }} aria-invalid={!!errors.by} aria-describedby={errors.by ? 'cs-be' : undefined} />
            <datalist id="cs-nurses">{nurses.map((n) => <option key={n} value={n} />)}</datalist>
            {errors.by && <p className="fe" id="cs-be">{errors.by}</p>}
          </div>
          <div>
            <label htmlFor="cs-time">Time collected</label>
            <input id="cs-time" type="time" value={time} onChange={(e) => { setTime(e.target.value); setErrors((x) => ({ ...x, time: '' })) }} aria-invalid={!!errors.time} />
            {errors.time && <p className="fe">{errors.time}</p>}
          </div>
        </div>
        <p className="hint" style={{ marginTop: 14 }}>Status will change to Sample collected.</p>
        {serverError && <p className="form-err" role="alert">{serverError}</p>}
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving}><Icon name="check" size={16} />{saving ? 'Saving…' : 'Confirm Collection'}</button>
        </div>
      </form>
    </Modal>
  )
}
