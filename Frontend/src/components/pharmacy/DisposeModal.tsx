import { useState } from 'react'
import type { FormEvent } from 'react'
import Modal from '../Modal'
import { Icon } from '../Icon'
import { api } from '../../api'
import type { Medicine } from '../../api'
import { num, wholeNum } from '../../lib/pharmacy'
import { MedHead, expiredSub } from './MedBits'

type Props = { medicine: Medicine; reasons: string[]; onClose: () => void; onSaved: (m: Medicine, units: number) => void }

export default function DisposeModal({ medicine: m, reasons, onClose, onSaved }: Props) {
  const [units, setUnits] = useState(String(m.stock))
  const [reason, setReason] = useState(m.expired ? 'Expired' : 'Damaged')
  const [error, setError] = useState('')
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    const n = wholeNum(units)
    if (n === null || n < 1) return setError('Enter a whole number of at least 1.')
    if (n > m.stock) return setError(`Only ${num(m.stock)} units are in stock.`)
    setError('')
    setSaving(true)
    setServerError('')
    try {
      onSaved(await api.disposeMedicine(m.id, { units: n, reason }), n)
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  const n = wholeNum(units) ?? 0
  const after = Math.max(m.stock - n, 0)
  return (
    <Modal title="Dispose Stock" subtitle="Remove expired or damaged units" icon={<Icon name="trash" size={22} />}
      tint="linear-gradient(135deg, #ffb020, #ff9a1f)" onClose={onClose} locked={saving}>
      <form className="m-body" onSubmit={submit} noValidate>
        <MedHead m={m} tone={m.expired ? 'bad' : undefined} sub={m.expired ? expiredSub(m) : `${m.category} · ${num(m.stock)} units in stock`}
          pill={m.expired ? <span className="ph-pill bad"><i />Expired</span> : undefined} />
        <div className="form" style={{ marginTop: 16 }}>
          <div className="unit-field">
            <label htmlFor="ds-units">Units to dispose</label>
            <input id="ds-units" inputMode="numeric" value={units} autoFocus autoComplete="off"
              onChange={(e) => { setUnits(e.target.value); setError('') }} aria-invalid={!!error} aria-describedby={error ? 'ds-e' : undefined} />
            <span>units</span>
          </div>
          <div>
            <label htmlFor="ds-reason">Reason</label>
            <select id="ds-reason" value={reason} onChange={(e) => setReason(e.target.value)}>
              {reasons.map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
          {error && <p className="fe full" id="ds-e">{error}</p>}
        </div>
        <div className="note-box"><b>Stock after disposal: {num(after)} units</b><span>{num(m.stock)} current − {num(n)} disposed. These units leave the totals.</span></div>
        {serverError && <p className="form-err" role="alert">{serverError}</p>}
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn danger" disabled={saving}><Icon name="trash" size={16} />{saving ? 'Disposing…' : 'Dispose Stock'}</button>
        </div>
      </form>
    </Modal>
  )
}
