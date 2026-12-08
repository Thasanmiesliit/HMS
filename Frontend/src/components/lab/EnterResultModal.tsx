import { useState } from 'react'
import type { FormEvent } from 'react'
import Modal from '../Modal'
import { Icon } from '../Icon'
import { TestHead } from './LabBits'
import { api } from '../../api'
import type { LabCatalog, LabTest } from '../../api'

type Props = { test: LabTest; catalog: LabCatalog | null; onClose: () => void; onSaved: (t: LabTest) => void }

export default function EnterResultModal({ test, catalog, onClose, onSaved }: Props) {
  const params = catalog?.tests.find((t) => t.name === test.test_name)?.params ?? []
  const [values, setValues] = useState<Record<string, string>>({})
  const [remarks, setRemarks] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    const e: Record<string, string> = {}
    for (const p of params) {
      const v = (values[p.name] ?? '').trim()
      const n = Number(v)
      if (v === '' || !Number.isFinite(n)) e[p.name] = 'Enter a number.'
      else if (n < 0 || n > 100000) e[p.name] = 'Must be 0 – 100000.'
    }
    setErrors(e)
    if (Object.keys(e).length) return
    setSaving(true)
    setServerError('')
    try {
      onSaved(await api.saveLabResult(test.id, { values: params.map((p) => ({ name: p.name, value: values[p.name].trim() })), remarks: remarks.trim() }))
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  return (
    <Modal title="Enter Result" subtitle="Type in the values and save" icon={<Icon name="pencil" size={22} />}
      tint="linear-gradient(135deg, #29d39c, #16b98f)" onClose={onClose} locked={saving}>
      <form className="m-body" onSubmit={submit} noValidate>
        <TestHead test={test} />
        <h3 className="hsec" style={{ marginTop: 18 }}>Result values</h3>
        {!catalog && <p className="hint">Loading the fields…</p>}
        {catalog && params.length === 0 && <p className="form-err" role="alert">This test isn’t in the lab list, so results can’t be entered.</p>}
        <div className="form">
          {params.map((p, i) => (
            <div key={p.name} className={params.length === 1 ? 'full' : ''}>
              <label htmlFor={`rv-${i}`}>{p.name}</label>
              <div className="unit-field">
                <input id={`rv-${i}`} inputMode="decimal" autoComplete="off" value={values[p.name] ?? ''} placeholder={`e.g. ${p.hint}`} autoFocus={i === 0}
                  onChange={(e) => { setValues((v) => ({ ...v, [p.name]: e.target.value })); setErrors((x) => ({ ...x, [p.name]: '' })) }}
                  aria-invalid={!!errors[p.name]} aria-describedby={errors[p.name] ? `rve-${i}` : undefined} />
                <span aria-hidden="true">{p.unit}</span>
              </div>
              {errors[p.name] && <p className="fe" id={`rve-${i}`}>{errors[p.name]}</p>}
            </div>
          ))}
          <div className="full">
            <label htmlFor="rv-remarks">Remarks (optional)</label>
            <textarea id="rv-remarks" rows={3} maxLength={300} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Add remarks for the doctor" />
          </div>
        </div>
        <p className="hint" style={{ marginTop: 12 }}>Saving will mark this test as Completed.</p>
        {serverError && <p className="form-err" role="alert">{serverError}</p>}
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving || params.length === 0}><Icon name="check" size={16} />{saving ? 'Saving…' : 'Save Result'}</button>
        </div>
      </form>
    </Modal>
  )
}
