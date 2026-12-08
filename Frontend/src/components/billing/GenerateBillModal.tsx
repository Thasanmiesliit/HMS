import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import Modal from '../Modal'
import { Icon } from '../Icon'
import PatientPicker from '../PatientPicker'
import type { PickedPatient } from '../PatientPicker'
import { api } from '../../api'
import type { ChargeKind, ChargeSet, Invoice } from '../../api'
import { rs } from '../../lib/pharmacy'
import { KIND_HELP, KIND_LABEL, KIND_ORDER } from '../../lib/billing'

type Props = { onClose: () => void; onSaved: (inv: Invoice) => void }
const MONEY = /^\d{1,8}(\.\d{1,2})?$/

export default function GenerateBillModal({ onClose, onSaved }: Props) {
  const [patient, setPatient] = useState<PickedPatient | null>(null)
  const [set, setSet] = useState<ChargeSet | null>(null)
  const [loading, setLoading] = useState(false)
  const [on, setOn] = useState<Partial<Record<ChargeKind, boolean>>>({})
  const [amt, setAmt] = useState<Partial<Record<ChargeKind, string>>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setSet(null); setOn({}); setAmt({}); setErrors({}); setServerError('')
    if (!patient) return
    let stale = false
    setLoading(true)
    api.billCharges(patient.id).then(
      (r) => {
        if (stale) return
        setSet(r)
        const o: Partial<Record<ChargeKind, boolean>> = {}
        const a: Partial<Record<ChargeKind, string>> = {}
        for (const k of KIND_ORDER) { const c = r.charges[k]; o[k] = c.count > 0; a[k] = c.count > 0 ? c.amount.toFixed(2) : '' }
        setOn(o); setAmt(a); setLoading(false)
      },
      () => { if (!stale) { setServerError("Couldn't load this patient's charges."); setLoading(false) } },
    )
    return () => { stale = true }
  }, [patient])

  const ticked = KIND_ORDER.filter((k) => on[k])
  const total = ticked.reduce((s, k) => s + (MONEY.test((amt[k] ?? '').trim()) ? Number(amt[k]) : 0), 0)

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    const e: Record<string, string> = {}
    if (!patient) e.patient = 'Choose a patient.'
    else if (!ticked.length) e.charges = 'Tick at least one charge.'
    for (const k of ticked) {
      const v = (amt[k] ?? '').trim()
      if (!MONEY.test(v) || Number(v) <= 0) e[k] = 'Enter an amount above 0 (up to 2 decimals).'
    }
    setErrors(e)
    if (Object.keys(e).length || !patient) return
    setSaving(true)
    setServerError('')
    try {
      onSaved(await api.createInvoice({ patient_id: patient.id, charges: ticked.map((k) => ({ kind: k, amount: (amt[k] ?? '').trim() })) }))
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  return (
    <Modal title="Generate Bill" subtitle="Create an invoice for a patient" icon={<Icon name="file" size={22} />}
      tint="linear-gradient(135deg, #1fb5f0, #3b6ff0)" onClose={onClose} locked={saving}>
      <form className="m-body" onSubmit={submit} noValidate>
        <div className="form">
          <div className="full">
            <span className="lbl" id="gb-p">Patient</span>
            <PatientPicker value={patient} onChange={(p) => { setPatient(p); setErrors({}) }} invalid={!!errors.patient} errorId="gb-pe" autoFocus />
            {errors.patient && <p className="fe" id="gb-pe">{errors.patient}</p>}
          </div>
          <div className="full">
            <span className="lbl" id="gb-c">Charges</span>
            {!patient && <p className="hint">Choose a patient to see what can be billed.</p>}
            {patient && loading && <p className="hint">Loading charges…</p>}
            {set && (
              <ul className="bl-charges" aria-labelledby="gb-c">
                {KIND_ORDER.map((k) => {
                  const c = set.charges[k]
                  const can = c.count > 0
                  return (
                    <li key={k} className={`${on[k] ? 'on' : ''} ${can ? '' : 'off'}`}>
                      <label className="bl-check">
                        <input type="checkbox" checked={!!on[k]} disabled={!can}
                          onChange={(e) => { setOn((x) => ({ ...x, [k]: e.target.checked })); setErrors((x) => ({ ...x, charges: '', [k]: '' })) }} />
                        <span className="bl-box"><Icon name="check" size={14} /></span>
                        <span className="bl-ctext"><b>{KIND_LABEL[k]}</b><small>{can ? KIND_HELP[k] : c.note}</small></span>
                      </label>
                      <div className="bl-amt">
                        <span>Rs.</span>
                        <input aria-label={`${KIND_LABEL[k]} amount`} inputMode="decimal" value={on[k] ? amt[k] ?? '' : can ? amt[k] ?? '' : '0.00'} disabled={!on[k]}
                          onChange={(e) => { setAmt((x) => ({ ...x, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: '' })) }} aria-invalid={!!errors[k]} />
                      </div>
                      {c.detail && on[k] && <p className="bl-detail">{c.detail}</p>}
                      {errors[k] && <p className="fe bl-err">{errors[k]}</p>}
                    </li>
                  )
                })}
              </ul>
            )}
            {errors.charges && <p className="fe">{errors.charges}</p>}
          </div>
        </div>
        {set && (
          <div className="note-box"><b>Total: {rs(total)}</b><span>{ticked.length ? ticked.map((k) => KIND_LABEL[k]).join(' + ') : 'Nothing ticked yet'}</span></div>
        )}
        {serverError && <p className="form-err" role="alert">{serverError}</p>}
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving}><Icon name="check" size={16} />{saving ? 'Generating…' : 'Generate Bill'}</button>
        </div>
      </form>
    </Modal>
  )
}
