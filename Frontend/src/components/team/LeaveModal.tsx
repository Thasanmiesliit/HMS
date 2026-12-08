import { useState } from 'react'
import type { FormEvent } from 'react'
import Modal from '../Modal'
import { Icon } from '../Icon'
import { todayISO, daysBetween } from '../../lib/format'
import { dmyDate } from '../../lib/appointments'
import type { LeaveInput, LeaveType, PersonKind } from '../../api'

export const LEAVE_LABEL: Record<LeaveType, string> = { annual: 'Annual leave', sick: 'Sick leave', casual: 'Casual leave', other: 'Other' }
export type Person = { kind: PersonKind; id: number; name: string; role: string }

export default function LeaveModal({ people, onClose, onSave }: { people: Person[]; onClose: () => void; onSave: (b: LeaveInput) => Promise<void> }) {
  const today = todayISO()
  const [who, setWho] = useState('')
  const [type, setType] = useState<LeaveType>('annual')
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const clear = (k: string) => setErrors((e) => (e[k] ? { ...e, [k]: '' } : e))
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  const days = from && to && to >= from ? daysBetween(from, to) + 1 : 0
  const person = people.find((p) => `${p.kind}-${p.id}` === who)

  function validate() {
    const e: Record<string, string> = {}
    if (!person) e.who = 'Choose a team member.'
    if (!from) e.from = 'Choose the first day.'
    else if (from < today) e.from = 'Leave can’t start in the past.'
    if (!to) e.to = 'Choose the last day.'
    else if (from && to < from) e.to = 'The last day can’t be before the first day.'
    else if (days > 60) e.to = 'Leave can be at most 60 days at a time.'
    if (reason.trim().length < 3) e.reason = 'Give a short reason.'
    return e
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length || !person) return
    setSaving(true)
    setServerError('')
    try {
      await onSave({ person_kind: person.kind, person_id: person.id, leave_type: type, from_date: from, to_date: to, reason: reason.trim() })
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  const groups = ['Doctor', 'Nurse', 'Attendant', 'Staff']
  return (
    <Modal title="Request Leave" subtitle="Send a leave request for approval" icon={<Icon name="cal" size={22} />} tint="linear-gradient(135deg, #1fb5f0, #3b6ff0)" onClose={onClose} locked={saving}>
      <form className="m-body" onSubmit={submit} noValidate>
        <div className="form">
          <div className="full">
            <label htmlFor="lv-who">Team member</label>
            <select id="lv-who" value={who} onChange={(e) => { setWho(e.target.value); clear('who') }} autoFocus aria-invalid={!!errors.who} aria-describedby={errors.who ? 'le-who' : undefined}>
              <option value="">Select…</option>
              {groups.map((g) => {
                const list = people.filter((p) => p.role === g)
                return list.length ? <optgroup key={g} label={g === 'Staff' ? 'Other staff' : `${g}s`}>{list.map((p) => <option key={`${p.kind}-${p.id}`} value={`${p.kind}-${p.id}`}>{p.name}</option>)}</optgroup> : null
              })}
            </select>
            {errors.who && <p className="fe" id="le-who">{errors.who}</p>}
          </div>
          <div className="full">
            <label htmlFor="lv-type">Leave type</label>
            <select id="lv-type" value={type} onChange={(e) => setType(e.target.value as LeaveType)}>
              {(Object.keys(LEAVE_LABEL) as LeaveType[]).map((t) => <option key={t} value={t}>{LEAVE_LABEL[t]}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="lv-from">First day</label>
            <input id="lv-from" type="date" min={today} value={from} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value); clear('from') }} aria-invalid={!!errors.from} aria-describedby={errors.from ? 'le-from' : undefined} />
            {errors.from && <p className="fe" id="le-from">{errors.from}</p>}
          </div>
          <div>
            <label htmlFor="lv-to">Last day</label>
            <input id="lv-to" type="date" min={from || today} value={to} onChange={(e) => { setTo(e.target.value); clear('to') }} aria-invalid={!!errors.to} aria-describedby={errors.to ? 'le-to' : undefined} />
            {errors.to && <p className="fe" id="le-to">{errors.to}</p>}
          </div>
          <div className="full">
            <label htmlFor="lv-reason">Reason</label>
            <textarea id="lv-reason" rows={3} maxLength={300} value={reason} onChange={(e) => { setReason(e.target.value); clear('reason') }} placeholder="e.g. Family event, medical appointment"
              aria-invalid={!!errors.reason} aria-describedby={errors.reason ? 'le-reason' : undefined} />
            {errors.reason && <p className="fe" id="le-reason">{errors.reason}</p>}
          </div>
        </div>
        {person && days > 0 && (
          <div className="note-box"><b>{LEAVE_LABEL[type].toUpperCase()} · {days} {days === 1 ? 'DAY' : 'DAYS'}</b><span>{person.name} · {dmyDate(from)}{to !== from ? ` – ${dmyDate(to)}` : ''} · Status will be set to Pending</span></div>
        )}
        {serverError && <p className="form-err" role="alert">{serverError}</p>}
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving}><Icon name="send" size={16} />{saving ? 'Sending…' : 'Send Request'}</button>
        </div>
      </form>
    </Modal>
  )
}
