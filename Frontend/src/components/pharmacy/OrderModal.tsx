import { useState } from 'react'
import type { FormEvent } from 'react'
import Modal from '../Modal'
import { Icon } from '../Icon'
import { api } from '../../api'
import type { Medicine } from '../../api'
import { rs, wholeNum } from '../../lib/pharmacy'
import { MedHead } from './MedBits'

type Props = { medicine: Medicine; onClose: () => void; onSaved: (m: Medicine, qty: number, supplier: string) => void }

export default function OrderModal({ medicine: m, onClose, onSaved }: Props) {
  const [qty, setQty] = useState('')
  const [supplier, setSupplier] = useState('')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)
  const clear = (k: string) => setErrors((x) => ({ ...x, [k]: '' }))

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    const e: Record<string, string> = {}
    const n = wholeNum(qty)
    if (n === null || n < 1 || n > 1000000) e.qty = 'Enter a whole number between 1 and 1,000,000.'
    if (supplier.trim().length < 2) e.supplier = 'Enter the supplier name.'
    setErrors(e)
    if (Object.keys(e).length || n === null) return
    setSaving(true)
    setServerError('')
    try {
      const r = await api.orderMedicine(m.id, { quantity: n, supplier: supplier.trim(), note: note.trim() })
      onSaved(r.medicine, n, supplier.trim())
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  const n = wholeNum(qty) ?? 0
  return (
    <Modal title="Urgent Reorder" subtitle="Send an order to the supplier" icon={<Icon name="warn" size={22} />}
      tint="linear-gradient(135deg, #ff6b7f, #ff4d6a)" onClose={onClose} locked={saving}>
      <form className="m-body" onSubmit={submit} noValidate>
        <MedHead m={m} tone={m.low || m.expired ? 'bad' : undefined} />
        <div className="form" style={{ marginTop: 16 }}>
          <div className="full unit-field">
            <label htmlFor="or-qty">Quantity to order</label>
            <input id="or-qty" inputMode="numeric" value={qty} placeholder="e.g. 500" autoFocus autoComplete="off"
              onChange={(e) => { setQty(e.target.value); clear('qty') }} aria-invalid={!!errors.qty} aria-describedby={errors.qty ? 'or-qe' : undefined} />
            <span>units</span>
            {errors.qty && <p className="fe" id="or-qe">{errors.qty}</p>}
          </div>
          <div className="full">
            <label htmlFor="or-sup">Supplier</label>
            <input id="or-sup" value={supplier} maxLength={100} placeholder="e.g. supplier name" autoComplete="off"
              onChange={(e) => { setSupplier(e.target.value); clear('supplier') }} aria-invalid={!!errors.supplier} aria-describedby={errors.supplier ? 'or-se' : undefined} />
            {errors.supplier && <p className="fe" id="or-se">{errors.supplier}</p>}
          </div>
          <div className="full">
            <label htmlFor="or-note">Note (optional)</label>
            <textarea id="or-note" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. deliver as soon as possible" />
          </div>
        </div>
        <div className="note-box"><b>Estimated cost: {rs(n * m.unit_price)}</b><span>The inventory updates when the stock arrives.</span></div>
        {serverError && <p className="form-err" role="alert">{serverError}</p>}
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn rose" disabled={saving}><Icon name="send" size={16} />{saving ? 'Sending…' : 'Send Order'}</button>
        </div>
      </form>
    </Modal>
  )
}
