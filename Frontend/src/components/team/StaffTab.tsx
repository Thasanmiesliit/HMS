import { useMemo, useState } from 'react'
import { Icon } from '../Icon'
import { useAccess } from '../../lib/access'
import { avatarBg, fromStaff, personInitials, STATUS_LABEL, TYPE_LABEL } from '../../lib/team'
import type { Member } from '../../lib/team'
import { accentFor, DEPARTMENTS } from '../../lib/departments'
import type { StaffKind, StaffList } from '../../api'

type Props = {
  data: StaffList | null
  error: string
  onRetry: () => void
  onAdd: () => void
  onPassword: (m: Member) => void
  onSchedule: (m: Member) => void
  onProfile: (m: Member) => void
}

const FILTERS: { value: '' | StaffKind; label: string }[] = [
  { value: '', label: 'Everyone' }, { value: 'nurse', label: 'Nurses' }, { value: 'attendant', label: 'Attendants' }, { value: 'staff', label: 'Other staff' },
]

export default function StaffTab({ data, error, onRetry, onAdd, onPassword, onSchedule, onProfile }: Props) {
  const edit = useAccess().change('team')
  const [kind, setKind] = useState<'' | StaffKind>('')
  const [dept, setDept] = useState('')
  const [q, setQ] = useState('')

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (data?.items ?? []).filter((s) =>
      (!kind || s.kind === kind) && (!dept || s.department === dept) &&
      (!needle || s.name.toLowerCase().includes(needle) || s.title.toLowerCase().includes(needle)))
  }, [data, kind, dept, q])

  if (error) return <div className="empty err" role="alert" style={{ marginTop: 24 }}><b>Couldn’t load staff</b>{error} <button className="lnk" onClick={onRetry}>Try again</button></div>
  if (!data) return <div className="dgrid" style={{ marginTop: 24 }} aria-busy="true" aria-label="Loading staff"><div className="skel" style={{ height: 300 }} /><div className="skel" style={{ height: 300 }} /><div className="skel" style={{ height: 300 }} /></div>

  return (
    <>
      <section className="afilters" aria-label="Filters">
        <label className="pfield">
          <Icon name="search" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or position..." aria-label="Search staff" autoComplete="off" />
        </label>
        <div className="achips" role="group" aria-label="Staff type">
          {FILTERS.map((f) => (
            <button key={f.value} aria-pressed={kind === f.value} onClick={() => setKind(f.value)}>{f.label} {data.counts[f.value === '' ? 'all' : f.value]}</button>
          ))}
        </div>
        <span className="psel">
          <select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department">
            <option value="">All departments</option>
            {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
          </select>
          <Icon name="chev" size={16} />
        </span>
      </section>

      <div className="dgrid">
        {shown.map((s) => {
          const m = fromStaff(s)
          const a = accentFor(s.department)
          return (
            <article className="dcard" key={s.id} aria-label={s.name}>
              {edit && <button className="keybtn" onClick={() => onPassword(m)} aria-label={`Change password for ${s.name}`} title="Change password"><Icon name="key" size={14} /></button>}
              <div className="dhead">
                <span className="dava" style={{ background: avatarBg(s.avatar, s.department) }}>{personInitials(s.name)}</span>
                <div className="dwho">
                  <h3>{s.name}</h3>
                  <p>{s.title} · {s.years_experience} {s.years_experience === 1 ? 'year' : 'years'}</p>
                </div>
                <span className={`dstat ${s.status}`}><i />{STATUS_LABEL[s.status]}</span>
              </div>
              <div className="ddept" style={{ color: a.label }}>{TYPE_LABEL[m.type]} · {s.department} department</div>
              <dl className="scontact">
                <div><dt>Phone</dt><dd>{s.phone ?? <span className="none">Not added</span>}</dd></div>
                <div><dt>Email</dt><dd>{s.email ?? <span className="none">Not added</span>}</dd></div>
                <div><dt>Today’s shift</dt><dd><b>{s.shift_start} – {s.shift_end}</b></dd></div>
              </dl>
              <div className="dfoot">
                {edit && <button className="dbtn solid" onClick={() => onSchedule(m)}>Schedule</button>}
                <button className="dbtn line" onClick={() => onProfile(m)}>View profile</button>
              </div>
            </article>
          )
        })}
        {shown.length === 0 && data.items.length > 0 && (
          <div className="empty" style={{ gridColumn: '1 / -1' }}>
            <b>No one matches.</b>
            <button className="lnk" onClick={() => { setKind(''); setDept(''); setQ('') }}>Clear filters</button>
          </div>
        )}
        {data.items.length === 0 && (
          <div className="empty" style={{ gridColumn: '1 / -1' }}><b>No nurses or staff yet.</b>Add the first one with the tile on the right.</div>
        )}
        {edit && <button className="addtile" onClick={onAdd}>
          <span className="plus"><Icon name="plus" size={24} /></span>
          <b>Add a team member</b>
          <small>Nurse, attendant or other staff</small>
        </button>}
      </div>
    </>
  )
}
