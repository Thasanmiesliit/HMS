import { useState } from 'react'
import { normalizePhone, PHONE_MESSAGE } from '../lib/phone'
import type { FormEvent } from 'react'
import Modal from './Modal'
import { Icon } from './Icon'
import { DEPARTMENTS } from '../lib/departments'
import { BLOOD_GROUPS, bloodClass, initials, sexLabel } from '../lib/format'
import type { Patient, PatientInput } from '../api'

type Props = {
  patient: Patient | null // null = registering a new patient
  onClose: () => void
  onSave: (data: PatientInput) => Promise<void>
}

export default function PatientFormModal({ patient, onClose, onSave }: Props) {
  const initial = {
    name: patient?.name ?? '',
    age: patient?.age != null ? String(patient.age) : '',
    gender: patient?.gender === 'M' || patient?.gender === 'F' ? patient.gender : '',
    blood: patient?.blood_group ?? '',
    phone: patient?.phone ?? '',
    dept: patient?.department ?? '',
  }
  const [name, setName] = useState(initial.name)
  const [age, setAge] = useState(initial.age)
  const [gender, setGender] = useState<string>(initial.gender)
  const [blood, setBlood] = useState(initial.blood)
  const [phone, setPhone] = useState(initial.phone)
  const [dept, setDept] = useState(initial.dept)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const clear = (k: string) => setErrors((e) => (e[k] ? { ...e, [k]: '' } : e))
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  const dirty = !!patient && JSON.stringify(initial) !== JSON.stringify({ name, age, gender, blood, phone, dept })

  function validate() {
    const e: Record<string, string> = {}
    if (name.trim().length < 2) e.name = 'Enter the patient’s full name.'
    const n = Number(age)
    if (age.trim() === '' || !Number.isInteger(n) || n < 0 || n > 130) e.age = 'Enter a whole number from 0 to 130.'
    if (!gender) e.gender = 'Choose Male or Female.'
    if (phone.trim() && !normalizePhone(phone.trim())) e.phone = PHONE_MESSAGE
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
      await onSave({
        name: name.trim(),
        age: Number(age),
        gender: gender as 'M' | 'F',
        blood_group: blood || null,
        phone: phone.trim() ? normalizePhone(phone.trim()) : null,
        department: dept || null,
      })
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  const ageNum = Number(age)
  const agePart = age.trim() !== '' && Number.isInteger(ageNum) ? `${ageNum} yrs` : ''
  const sub = [agePart, gender ? sexLabel(gender) : ''].filter(Boolean).join(' · ')

  return (
    <Modal
      title={patient ? 'Edit Patient Record' : 'Register New Patient'}
      subtitle={patient ? 'Update this patient’s details' : 'Create a new patient record'}
      icon={<Icon name={patient ? 'pencil' : 'userplus'} size={22} />}
      tint={patient ? 'linear-gradient(135deg,#0ea5e9,#0284c7)' : 'linear-gradient(135deg,#34d399,#14b8a6)'}
      onClose={onClose}
      locked={saving}
    >
      <form className="m-body" onSubmit={submit} noValidate>
        <div className="pcard" aria-hidden="true">
          <span className={`ava g${patient ? patient.id % 3 : 0}`}>{patient ? initials(name || patient.name) : '?'}</span>
          <div>
            <b>{name.trim() || (patient ? patient.name : 'New patient')}</b>
            <small>{sub || (patient ? '—' : 'Fill in the details below')}</small>
            <em>{patient ? patient.patient_code : 'ID assigned on save'}</em>
          </div>
          <span className={`bg ${bloodClass(blood || null)}`}>{blood || '—'}</span>
        </div>
        {dirty && <span className="unsaved">Unsaved changes</span>}

        <div className="form">
          <div className="full">
            <label htmlFor="f-name">Full name</label>
            <span className="inp">
              <Icon name="user" size={16} />
              <input id="f-name" value={name} onChange={(e) => { setName(e.target.value); clear('name') }} placeholder="e.g. John Doe" autoFocus autoComplete="off"
                aria-invalid={!!errors.name} aria-describedby={errors.name ? 'e-name' : undefined} />
            </span>
            {errors.name && <p className="fe" id="e-name">{errors.name}</p>}
          </div>
          <div>
            <label htmlFor="f-age">Age</label>
            <input id="f-age" inputMode="numeric" value={age} onChange={(e) => { setAge(e.target.value); clear('age') }} placeholder="e.g. 35" autoComplete="off"
              aria-invalid={!!errors.age} aria-describedby={errors.age ? 'e-age' : undefined} />
            {errors.age && <p className="fe" id="e-age">{errors.age}</p>}
          </div>
          <div>
            <span className="lbl" id="g-lbl">Gender</span>
            <div className="seg" role="group" aria-labelledby="g-lbl">
              {([['M', 'Male'], ['F', 'Female']] as const).map(([v, l]) => (
                <button type="button" key={v} aria-pressed={gender === v} onClick={() => { setGender(v); clear('gender') }}>{l}</button>
              ))}
            </div>
            {errors.gender && <p className="fe">{errors.gender}</p>}
          </div>
          <div>
            <label htmlFor="f-phone">Phone number</label>
            <span className="inp">
              <Icon name="phone" size={16} />
              <input id="f-phone" type="tel" value={phone} onChange={(e) => { setPhone(e.target.value); clear('phone') }} placeholder="+94 77 000 0000"
                aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'e-phone' : undefined} />
            </span>
            {errors.phone && <p className="fe" id="e-phone">{errors.phone}</p>}
          </div>
          <div>
            <label htmlFor="f-dept">Department (optional)</label>
            <select id="f-dept" value={dept} onChange={(e) => setDept(e.target.value)}>
              <option value="">Not assigned</option>
              {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
              {dept && !DEPARTMENTS.includes(dept) && <option>{dept}</option>}
            </select>
          </div>
          <div className="full">
            <span className="lbl" id="b-lbl">Blood group</span>
            <div className="bgrid" role="group" aria-labelledby="b-lbl">
              {BLOOD_GROUPS.map((g) => (
                <button type="button" key={g} className={`bb ${bloodClass(g)}`} aria-pressed={blood === g}
                  onClick={() => setBlood(blood === g ? '' : g)}>{g}</button>
              ))}
            </div>
          </div>
        </div>
        {serverError && <p className="form-err" role="alert">{serverError}</p>}
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving}>
            <Icon name="check" />{saving ? 'Saving…' : 'Save Patient'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
