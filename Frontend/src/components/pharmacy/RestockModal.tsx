import { useState } from 'react'
import type { FormEvent } from 'react'
import Modal from '../Modal'
import { Icon } from '../Icon'
import { api } from '../../api'
import type { Medicine } from '../../api'
import { monthPassed, num, readExpiry, showExpiry, wholeNum } from '../../lib/pharmacy'
import { MedHead } from './MedBits'

type Props = { medicine: Medicine; onClose: () => void; onSaved: (m: Medicine) => void }

export default function RestockModal({ medicine: m, onClose, onSaved }: Props) {
  const [units, setUnits] = useState('')
  const [expiry, setExpiry] = useState(m.expired ? '' : showExpiry(m.expiry))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    const e: Record<string, string> = {}
    const n = wholeNum(units)
    const ym = readExpiry(expiry)
    if (n === null || n < 1) e.units = 'Enter how many units arrived, as a whole number (1 or more).'
    if (!ym) e.expiry = 'Use the format MM/YYYY, for example 08/2028.'
    else if (monthPassed(ym)) e.expiry = 'That batch has already expired.'
    setErrors(e)
    if (Object.keys(e).length || n === null || !ym) return
    setSaving(true)
    setServerError('')
    try {
      onSaved(await api.restock(m.id, { units: n, expiry: ym }))
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  const add = wholeNum(units) ?? 0
  return (
    <Modal title="Restock" subtitle="Stock has arrived" icon={<Icon name="box" size={22} />}
      tint="linear-gradient(135deg, #19d3a5, #17a97b)" onClose={onClose} locked={saving}>
      <form className="m-body" onSubmit={submit} noValidate>
        <MedHead m={m} />
        <div className="form" style={{ marginTop: 16 }}>
          <div className="unit-field">
            <label htmlFor="rs-units">Units received</label>
            <input id="rs-units" inputMode="numeric" value={units} placeholder="e.g. 500" autoFocus autoComplete="off"
              onChange={(e) => { setUnits(e.target.value); setErrors((x) => ({ ...x, units: '' })) }} aria-invalid={!!errors.units} aria-describedby={errors.units ? 'rs-ue' : undefined} />
            <span>units</span>
            {errors.units && <p className="fe" id="rs-ue">{errors.units}</p>}
          </div>
          <div className="cal-field">
            <label htmlFor="rs-exp">Batch expiry</label>
            <input id="rs-exp" value={expiry} placeholder="MM/YYYY" maxLength={7} autoComplete="off"
              onChange={(e) => { setExpiry(e.target.value); setErrors((x) => ({ ...x, expiry: '' })) }} aria-invalid={!!errors.expiry} aria-describedby={errors.expiry ? 'rs-ee' : undefined} />
            <Icon name="cal" size={18} />
            {errors.expiry && <p className="fe" id="rs-ee">{errors.expiry}</p>}
          </div>
        </div>
        <div className="note-box"><b>New total: {num(m.stock + add)} units</b><span>{num(m.stock)} current + {num(add)} received</span></div>
        {serverError && <p className="form-err" role="alert">{serverError}</p>}
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving}><Icon name="check" size={16} />{saving ? 'Saving…' : 'Confirm Restock'}</button>
        </div>
      </form>
    </Modal>
  )
}
