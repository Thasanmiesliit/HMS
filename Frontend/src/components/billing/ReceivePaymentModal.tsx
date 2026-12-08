import { useState } from 'react'
import type { FormEvent } from 'react'
import Modal from '../Modal'
import { Icon } from '../Icon'
import { api } from '../../api'
import type { Invoice, PayMethod } from '../../api'
import { rs } from '../../lib/pharmacy'
import { servicesText } from '../../lib/billing'
import { todayISO } from '../../lib/format'

type Props = { invoice: Invoice; onClose: () => void; onSaved: (inv: Invoice) => void }
const MONEY = /^\d{1,8}(\.\d{1,2})?$/

export default function ReceivePaymentModal({ invoice: inv, onClose, onSaved }: Props) {
  const [amount, setAmount] = useState(inv.balance.toFixed(2))
  const [date, setDate] = useState(todayISO())
  const [method, setMethod] = useState<PayMethod>('cash')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    const e: Record<string, string> = {}
    const v = amount.trim()
    if (!MONEY.test(v) || Number(v) <= 0) e.amount = 'Enter the amount received (more than 0, up to 2 decimals).'
    else if (Number(v) > inv.balance + 0.0001) e.amount = `That is more than the balance (${rs(inv.balance)}).`
    if (!date) e.date = 'Choose the payment date.'
    else if (date > todayISO()) e.date = 'The date can’t be in the future.'
    else if (date < inv.created_on) e.date = 'The date can’t be before the invoice date.'
    setErrors(e)
    if (Object.keys(e).length) return
    setSaving(true)
    setServerError('')
    try {
      onSaved(await api.payInvoice(inv.id, { amount: v, date, method }))
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  const n = MONEY.test(amount.trim()) ? Number(amount) : 0
  const after = Math.max(Math.round((inv.balance - n) * 100) / 100, 0)
  return (
    <Modal title="Receive Payment" subtitle="Record a payment for an invoice" icon={<Icon name="wallet" size={22} />}
      tint="linear-gradient(135deg, #19d3a5, #17a97b)" onClose={onClose} locked={saving}>
      <form className="m-body" onSubmit={submit} noValidate>
        <div className="thead bl-head">
          <div><b className="bl-code">#{inv.code}</b><span className="bl-who">{inv.patient_name}</span><small>{servicesText(inv)}</small></div>
          <span className="bl-pill pending"><i />Pending Payment</span>
        </div>
        <div className="form" style={{ marginTop: 16 }}>
          <div className="full bl-rs">
            <label htmlFor="rp-amt">Amount received</label>
            <span aria-hidden="true">Rs.</span>
            <input id="rp-amt" inputMode="decimal" value={amount} autoFocus autoComplete="off"
              onChange={(e) => { setAmount(e.target.value); setErrors((x) => ({ ...x, amount: '' })) }} aria-invalid={!!errors.amount} aria-describedby={errors.amount ? 'rp-ae' : undefined} />
            {errors.amount && <p className="fe" id="rp-ae">{errors.amount}</p>}
          </div>
          <div>
            <label htmlFor="rp-date">Payment date</label>
            <input id="rp-date" type="date" value={date} min={inv.created_on} max={todayISO()}
              onChange={(e) => { setDate(e.target.value); setErrors((x) => ({ ...x, date: '' })) }} aria-invalid={!!errors.date} aria-describedby={errors.date ? 'rp-de' : undefined} />
            {errors.date && <p className="fe" id="rp-de">{errors.date}</p>}
          </div>
          <div>
            <span className="lbl" id="rp-m">Payment method</span>
            <div className="segr two" role="radiogroup" aria-labelledby="rp-m">
              {(['cash', 'card'] as PayMethod[]).map((m) => (
                <label key={m}>
                  <input type="radio" name="method" className="sr-only" checked={method === m} onChange={() => setMethod(m)} />
                  <span>{m === 'cash' ? 'Cash' : 'Card'}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
        <div className="note-box">
          <b>Balance after payment: {rs(after)}</b>
          <span>{after === 0 ? 'The invoice will be marked as Paid.' : 'The invoice will stay Pending until the balance is paid.'}</span>
        </div>
        {serverError && <p className="form-err" role="alert">{serverError}</p>}
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving}><Icon name="check" size={16} />{saving ? 'Saving…' : 'Record Payment'}</button>
        </div>
      </form>
    </Modal>
  )
}
