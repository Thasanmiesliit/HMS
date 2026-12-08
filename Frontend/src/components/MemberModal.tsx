import { useState } from 'react'
import { normalizePhone, PHONE_MESSAGE } from '../lib/phone'
import type { FormEvent } from 'react'
import Modal from './Modal'
import { Icon } from './Icon'
import { DEPARTMENTS } from '../lib/departments'
import { AVATARS, STATUS_LABEL, TYPE_LABEL, avatarBg, personInitials } from '../lib/team'
import type { DutyStatus, Member, MemberInput, MemberType } from '../lib/team'
import type { Avatar } from '../api'

type Props = {
  member: Member | null // null = adding someone new
  defaultType?: MemberType
  mode: 'full' | 'schedule' // "schedule" only shows status + shift times
  onClose: () => void
  onSave: (type: MemberType, data: MemberInput) => Promise<void>
  onDelete?: () => void
}

// Shift times offered in the dropdowns: every 30 minutes
const TIMES = Array.from({ length: 38 }, (_, i) => {
  const m = 5 * 60 + i * 30
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
})
const withCurrent = (v: string) => (TIMES.includes(v) ? TIMES : [...TIMES, v].sort())

export default function MemberModal({ member, defaultType = 'doctor', mode, onClose, onSave, onDelete }: Props) {
  const editing = !!member
  const scheduleOnly = mode === 'schedule' && editing
  const [type, setType] = useState<MemberType>(member?.type ?? defaultType)
  const [avatar, setAvatar] = useState<Avatar | null>(member?.avatar ?? null)
  const [name, setName] = useState(member?.name ?? '')
  const [title, setTitle] = useState(member?.title ?? '')
  const [years, setYears] = useState(member ? String(member.years_experience) : '')
  const [dept, setDept] = useState(member?.department ?? 'Cardiology')
  const [phone, setPhone] = useState(member?.phone ?? '')
  const [email, setEmail] = useState(member?.email ?? '')
  const [status, setStatus] = useState<DutyStatus>(member?.status ?? 'on_duty')
  const [start, setStart] = useState(member?.shift_start ?? '09:00')
  const [end, setEnd] = useState(member?.shift_end ?? (defaultType === 'doctor' ? '13:00' : '17:00'))
  const [days, setDays] = useState(member?.work_days ?? '1111100')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const clear = (k: string) => setErrors((e) => (e[k] ? { ...e, [k]: '' } : e))
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  // A doctor can't become a nurse (they live in different lists), but nurse / attendant / staff can swap
  const typeLocked = (t: MemberType) => editing && (member!.type === 'doctor' ? t !== 'doctor' : t === 'doctor')
  const statuses: DutyStatus[] = type === 'doctor' ? ['on_duty', 'in_surgery', 'off_duty'] : ['on_duty', 'off_duty']

  function pickType(t: MemberType) {
    setType(t)
    if (t !== 'doctor' && status === 'in_surgery') setStatus('on_duty')
    if (!editing) setEnd(t === 'doctor' ? '13:00' : '17:00')
  }

  function validate() {
    const e: Record<string, string> = {}
    if (!scheduleOnly) {
      if (name.trim().length < 2) e.name = 'Enter the full name.'
      if (!title.trim()) e.title = 'Enter a position, for example "Senior Consultant".'
      const n = Number(years)
      if (years.trim() === '' || !Number.isInteger(n) || n < 0 || n > 60) e.years = 'Enter whole years from 0 to 60.'
      if (!dept) e.dept = 'Choose a department.'
      if (phone.trim() && !normalizePhone(phone.trim())) e.phone = PHONE_MESSAGE
      if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) e.email = 'Enter an email like name@hospital.com.'
    }
    if (end <= start) e.shift = 'Shift must end after it starts.'
    if (type === 'doctor' && !scheduleOnly && !days.includes('1')) e.days = 'Choose at least one working day.'
    return e
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    setSaving(true)
    setServerError('')
    try {
      const m = member
      await onSave(type, {
        name: scheduleOnly ? m!.name : name.trim(),
        title: scheduleOnly ? m!.title : title.trim(),
        department: scheduleOnly ? m!.department : dept,
        years_experience: scheduleOnly ? m!.years_experience : Number(years),
        status,
        shift_start: start,
        shift_end: end,
        phone: scheduleOnly ? m!.phone : phone.trim() ? normalizePhone(phone.trim()) : null,
        email: scheduleOnly ? m!.email : email.trim() || null,
        avatar: scheduleOnly ? m!.avatar : avatar,
        work_days: type === 'doctor' ? (scheduleOnly ? m!.work_days : days) : undefined,
      })
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  const heading = scheduleOnly ? `Schedule · ${member!.name}` : editing ? 'Edit Staff Member' : 'Add New Staff Member'
  const subtitle = scheduleOnly ? 'Change today’s status and shift times' : editing ? 'Update this team member’s details' : 'Add a doctor, nurse, attendant, or other staff member'
  const ico = <Icon name={scheduleOnly ? 'clock' : 'userplus'} size={24} />

  return (
    <Modal title={heading} subtitle={subtitle} icon={ico} tint="linear-gradient(135deg, #1fb5f0, #3b6ff0)" wide={!scheduleOnly} onClose={onClose} locked={saving}>
      <form className="m-body" onSubmit={submit} noValidate>
        {!scheduleOnly && (
          <div className="mprev" aria-label="Preview">
            <span className="mp-ava" style={{ background: avatarBg(avatar, dept) }} aria-hidden="true">{name.trim() ? personInitials(name) : '?'}</span>
            <div className="mp-who">
              <b>{name.trim() || 'New team member'}</b>
              <small>{title.trim() || 'Fill in the details below'}</small>
            </div>
            <span className={`dstat ${status}`}><i />{STATUS_LABEL[status]}</span>
            <div className="mp-line">{TYPE_LABEL[type]} · {dept || 'No'} department</div>
            <div className="mp-shift">Today’s shift: <b>{start} – {end}</b></div>
          </div>
        )}

        <div className="form">
          {!scheduleOnly && (
            <>
              <div className="segr-wrap">
                <span className="lbl" id="mt-l">Member type</span>
                <div className="segr" role="radiogroup" aria-labelledby="mt-l">
                  {(Object.keys(TYPE_LABEL) as MemberType[]).map((t) => (
                    <label key={t} className={typeLocked(t) ? 'dis' : ''}>
                      <input type="radio" name="mtype" className="sr-only" checked={type === t} disabled={typeLocked(t)} onChange={() => pickType(t)} />
                      <span>{TYPE_LABEL[t]}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="swatch-wrap">
                <span className="lbl" id="av-l">Avatar colour</span>
                <div className="swatches" role="radiogroup" aria-labelledby="av-l">
                  {AVATARS.map((a) => (
                    <label key={a.value} title={a.label}>
                      <input type="radio" name="avatar" className="sr-only" checked={avatar === a.value} onChange={() => setAvatar(a.value)} aria-label={a.label} />
                      <span style={{ background: `linear-gradient(135deg, ${a.from}, ${a.to})` }} />
                    </label>
                  ))}
                </div>
              </div>

              <div className="full">
                <label htmlFor="m-name">Full name</label>
                <input id="m-name" value={name} onChange={(e) => { setName(e.target.value); clear('name') }} placeholder="e.g. Emily Watson" autoFocus
                  aria-invalid={!!errors.name} aria-describedby={errors.name ? 'me-name' : undefined} />
                {errors.name && <p className="fe" id="me-name">{errors.name}</p>}
              </div>
              <div>
                <label htmlFor="m-title">Position</label>
                <input id="m-title" value={title} onChange={(e) => { setTitle(e.target.value); clear('title') }} placeholder="e.g. Senior Consultant"
                  aria-invalid={!!errors.title} aria-describedby={errors.title ? 'me-title' : undefined} />
                {errors.title && <p className="fe" id="me-title">{errors.title}</p>}
              </div>
              <div>
                <label htmlFor="m-years">Years of experience</label>
                <input id="m-years" inputMode="numeric" value={years} onChange={(e) => { setYears(e.target.value); clear('years') }} placeholder="e.g. 8"
                  aria-invalid={!!errors.years} aria-describedby={errors.years ? 'me-years' : undefined} />
                {errors.years && <p className="fe" id="me-years">{errors.years}</p>}
              </div>
              <div className="full">
                <label htmlFor="m-dept">Department</label>
                <select id="m-dept" value={dept} onChange={(e) => { setDept(e.target.value); clear('dept') }} aria-invalid={!!errors.dept}>
                  {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
                  {dept && !DEPARTMENTS.includes(dept) && <option>{dept}</option>}
                </select>
                {errors.dept && <p className="fe">{errors.dept}</p>}
              </div>
              <div>
                <label htmlFor="m-phone">Phone number</label>
                <input id="m-phone" type="tel" value={phone} onChange={(e) => { setPhone(e.target.value); clear('phone') }} placeholder="+94 77 000 0000"
                  aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'me-phone' : undefined} />
                {errors.phone && <p className="fe" id="me-phone">{errors.phone}</p>}
              </div>
              <div>
                <label htmlFor="m-email">Email</label>
                <input id="m-email" type="email" value={email} onChange={(e) => { setEmail(e.target.value); clear('email') }} placeholder="name@hospital.com"
                  aria-invalid={!!errors.email} aria-describedby={errors.email ? 'me-email' : undefined} />
                {errors.email && <p className="fe" id="me-email">{errors.email}</p>}
              </div>
            </>
          )}

          {editing && (
            <div className="full">
              <label htmlFor="m-status">Status today</label>
              <select id="m-status" value={status} onChange={(e) => setStatus(e.target.value as DutyStatus)} autoFocus={scheduleOnly}>
                {statuses.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="m-start">Shift start</label>
            <select id="m-start" value={start} onChange={(e) => { setStart(e.target.value); clear('shift') }} aria-invalid={!!errors.shift}>
              {withCurrent(start).map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="m-end">Shift end</label>
            <select id="m-end" value={end} onChange={(e) => { setEnd(e.target.value); clear('shift') }} aria-invalid={!!errors.shift}
              aria-describedby={errors.shift ? 'me-shift' : undefined}>
              {withCurrent(end).map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          {errors.shift && <p className="fe full" id="me-shift" style={{ marginTop: -6 }}>{errors.shift}</p>}
          {type === 'doctor' && !scheduleOnly && (
            <div className="full">
              <span className="lbl" id="wd-l">Working days</span>
              <div className="wdays" role="group" aria-labelledby="wd-l">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => (
                  <button key={d} type="button" aria-pressed={days[i] === '1'} aria-label={['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][i]}
                    onClick={() => { setDays(days.slice(0, i) + (days[i] === '1' ? '0' : '1') + days.slice(i + 1)); clear('days') }}>{d}</button>
                ))}
              </div>
              {errors.days && <p className="fe">{errors.days}</p>}
            </div>
          )}
        </div>

        {serverError && <p className="form-err" role="alert">{serverError}</p>}
        <div className="m-foot">
          {editing && onDelete && !scheduleOnly && (
            <button type="button" className="btn danger" style={{ marginRight: 'auto' }} onClick={onDelete} disabled={saving}>Delete</button>
          )}
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving}>
            <Icon name="check" size={16} />{saving ? 'Saving…' : editing ? 'Save Changes' : 'Add Member'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
