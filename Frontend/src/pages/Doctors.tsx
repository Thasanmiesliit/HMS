import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import type { AppointmentStatus, Doctor, DoctorAppointment, DoctorInput, StaffInput, StaffList } from '../api'
import { Icon } from '../components/Icon'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import MemberModal from '../components/MemberModal'
import PasswordModal from '../components/PasswordModal'
import { useAccess } from '../lib/access'
import StaffTab from '../components/team/StaffTab'
import AttendanceTab from '../components/team/AttendanceTab'
import LeaveTab from '../components/team/LeaveTab'
import { DEPARTMENTS, accentFor } from '../lib/departments'
import { STATUS_LABEL, TYPE_LABEL, avatarBg, fromDoctor, personInitials } from '../lib/team'
import type { Member, MemberInput, MemberType } from '../lib/team'

const APPT_MINUTES = 45 // each appointment bar is 45 minutes long (as in the Figma design)
const APPT_LABEL: Record<AppointmentStatus, string> = {
  scheduled: 'Scheduled', confirmed: 'Confirmed', checked_in: 'Checked-In', in_progress: 'In Progress', completed: 'Completed', cancelled: 'Cancelled',
}

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
const TABS = ['Doctors', 'Nurses & Staff', 'Attendance', 'Leave'] as const
type Tab = (typeof TABS)[number]
type Status = 'loading' | 'error' | 'ready'

// Where the hour lines and time labels go on a shift bar
function shiftScale(start: string, end: string) {
  const s = toMin(start)
  const e = toMin(end)
  const total = e - s
  const pct = (m: number) => ((m - s) / total) * 100
  const step = total / 60 > 5 ? 2 : 1
  const lines: number[] = []
  const labels: { text: string; left: number; align: 'l' | 'c' | 'r' }[] = [{ text: start, left: 0, align: 'l' }]
  for (let h = Math.ceil(s / 60); h * 60 < e; h++) {
    const m = h * 60
    if (m <= s) continue
    lines.push(pct(m))
    const p = pct(m)
    if ((h - Math.ceil(s / 60)) % step === 0 && p > 9 && p < 91) labels.push({ text: hhmm(m), left: p, align: 'c' })
  }
  labels.push({ text: end, left: 100, align: 'r' })
  return { s, e, total, pct, lines, labels }
}

function DoctorCard({ d, nowMin, onPassword, onSchedule, onProfile }: {
  d: Doctor; nowMin: number; onPassword: () => void; onSchedule: () => void; onProfile: () => void
}) {
  const { change } = useAccess()
  const edit = change('team')
  const a = accentFor(d.department)
  const sc = shiftScale(d.shift_start, d.shift_end)
  const next: DoctorAppointment | undefined = d.appointments.find((x) => toMin(x.time) >= nowMin)
  const nextText = next
    ? <><b>{next.time} · {next.patient}</b></>
    : <span className="none">{d.appointments.length ? 'No more appointments today' : 'No appointments today'}</span>

  return (
    <article className="dcard" aria-label={d.name}>
      {edit && <button className="keybtn" onClick={onPassword} aria-label={`Change password for ${d.name}`} title="Change password"><Icon name="key" size={14} /></button>}
      <div className="dhead">
        <span className="dava" style={{ background: avatarBg(d.avatar, d.department) }}>{personInitials(d.name)}</span>
        <div className="dwho">
          <h3>{d.name}</h3>
          <p>{d.title} · {d.years_experience} {d.years_experience === 1 ? 'year' : 'years'}</p>
        </div>
        <span className={`dstat ${d.status}`}><i />{STATUS_LABEL[d.status]}</span>
      </div>
      <div className="ddept" style={{ color: a.label }}>{d.department} department</div>
      <div className="dnext"><span>Next appointment</span>{nextText}</div>
      <div className="dshift-h"><span>Today's shift</span><span>{d.shift_start} – {d.shift_end}</span></div>
      <div className="dbar" role="img" aria-label={
        d.appointments.length
          ? `Appointments today: ${d.appointments.map((x) => `${x.time} ${x.patient} (${APPT_LABEL[x.status]})`).join(', ')}`
          : 'No appointments today'}>
        {sc.lines.map((p) => <i key={p} className="hl" style={{ left: `${p}%` }} />)}
        {d.appointments.filter((x) => toMin(x.time) >= sc.s && toMin(x.time) < sc.e).map((x) => (
          <span key={x.id} className={`ab ${x.status}`} title={`${x.time} · ${x.patient} · ${APPT_LABEL[x.status]}`}
            style={{ left: `${sc.pct(toMin(x.time))}%`, width: `${(Math.min(APPT_MINUTES, sc.e - toMin(x.time)) / sc.total) * 100}%` }}>
            {x.time}
          </span>
        ))}
      </div>
      <div className="dlabels" aria-hidden="true">
        {sc.labels.map((l) => (
          <span key={l.text + l.left} className={l.align} style={l.align === 'c' ? { left: `${l.left}%` } : undefined}>{l.text}</span>
        ))}
      </div>
      <div className="dfoot">
        {edit && <button className="dbtn solid" onClick={onSchedule}>Schedule</button>}
        <button className="dbtn line" onClick={onProfile}>View profile</button>
      </div>
    </article>
  )
}

export default function Doctors() {
  const nav = useNavigate()
  const { change } = useAccess()
  const canEdit = change('team')
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [staff, setStaff] = useState<StaffList | null>(null)
  const [staffError, setStaffError] = useState('')
  const [status, setStatus] = useState<Status>('loading')
  const [loadError, setLoadError] = useState('')
  const [dept, setDept] = useState('')
  const [urlParams, setUrlParams] = useSearchParams()
  const [tab, setTab] = useState<Tab>(urlParams.get('tab') === 'staff' ? 'Nurses & Staff' : 'Doctors')
  useEffect(() => { if (urlParams.has('tab')) setUrlParams({}, { replace: true }) }, [urlParams, setUrlParams])
  const [now, setNow] = useState(() => new Date())

  const [form, setForm] = useState<{ member: Member | null; mode: 'full' | 'schedule'; type: MemberType } | null>(null)
  const [profile, setProfile] = useState<Member | null>(null)
  const [pwFor, setPwFor] = useState<Member | null>(null)
  const [toDelete, setToDelete] = useState<Member | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  async function load() {
    try {
      setDoctors(await api.listDoctors())
      setStatus('ready')
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load doctors.')
      setStatus('error')
    }
  }
  async function loadStaff() {
    try {
      setStaff(await api.listStaff())
      setStaffError('')
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'Failed to load staff.')
    }
  }
  useEffect(() => {
    void load()
    void loadStaff()
    const tick = window.setInterval(() => setNow(new Date()), 60_000) // keeps "next appointment" fresh
    return () => {
      window.clearInterval(tick)
      window.clearTimeout(toastTimer.current)
    }
  }, [])

  function retry() {
    setStatus('loading')
    void load()
  }
  function showToast(t: { text: string; bad?: boolean }) {
    setToast(t)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3200)
  }
  const tabToast = (text: string, bad?: boolean) => showToast({ text, bad })

  const visible = useMemo(() => doctors.filter((d) => !dept || d.department === dept), [doctors, dept])
  const staffOn = staff?.items.filter((s) => s.status === 'on_duty').length ?? 0
  const onDuty = doctors.filter((d) => d.status === 'on_duty').length + staffOn
  const inSurgery = doctors.filter((d) => d.status === 'in_surgery').length
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const eyebrow = `${now.toLocaleDateString('en-GB', { weekday: 'long' })} · ${now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })} · Care team`
  const people = useMemo(() => [
    ...doctors.map((d) => ({ kind: 'doctor' as const, id: d.id, name: d.name, role: 'Doctor' })),
    ...(staff?.items ?? []).map((s) => ({ kind: 'staff' as const, id: s.id, name: s.name, role: TYPE_LABEL[s.kind] })),
  ], [doctors, staff])

  async function save(type: MemberType, data: MemberInput) {
    const editing = form?.member
    if (type === 'doctor') {
      const input = data as DoctorInput
      const saved = editing ? await api.updateDoctor(editing.id, input) : await api.createDoctor(input)
      setDoctors((list) => (editing ? list.map((d) => (d.id === saved.id ? saved : d)) : [...list, saved]))
      showToast({ text: editing ? `Saved changes to ${saved.name}` : `${saved.name} added to the team` })
    } else {
      const input = { ...data, kind: type, status: data.status === 'in_surgery' ? 'on_duty' : data.status } as StaffInput
      const saved = editing ? await api.updateStaff(editing.id, input) : await api.createStaff(input)
      await loadStaff()
      showToast({ text: editing ? `Saved changes to ${saved.name}` : `${saved.name} added to the team` })
      if (!editing) setTab('Nurses & Staff')
    }
    setForm(null)
  }

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    try {
      if (toDelete.type === 'doctor') {
        await api.deleteDoctor(toDelete.id)
        setDoctors((list) => list.filter((d) => d.id !== toDelete.id))
      } else {
        await api.deleteStaff(toDelete.id)
        await loadStaff()
      }
      showToast({ text: `${toDelete.name} removed` })
      setProfile(null)
    } catch (err) {
      showToast({ text: err instanceof Error ? err.message : 'Could not delete.', bad: true })
    } finally {
      setDeleting(false)
      setToDelete(null)
    }
  }

  async function savePassword(pw: string) {
    if (!pwFor) return
    await (pwFor.type === 'doctor' ? api.setDoctorPassword(pwFor.id, pw) : api.setStaffPassword(pwFor.id, pw))
    showToast({ text: `Password updated for ${pwFor.name}` })
    setPwFor(null)
  }

  const openAdd = () => setForm({ member: null, mode: 'full', type: tab === 'Nurses & Staff' ? 'nurse' : 'doctor' })
  const profileDoctor = profile?.type === 'doctor' ? doctors.find((d) => d.id === profile.id) : undefined

  return (
    <>
      <section className="dbanner">
        <svg className="beat" viewBox="0 0 560 154" preserveAspectRatio="none" aria-hidden="true">
          <path pathLength="1" d="M0 88 H140 l14 -10 l14 10 H255 l16 10 l18 -86 l20 130 l16 -54 H420 l14 -14 l16 14 H560" />
        </svg>
        <div className="dtxt">
          <div className="eyebrow">{eyebrow}</div>
          <h1>Doctors &amp; Staff</h1>
          <div className="dchips">
            <span className="dchip"><i style={{ background: '#36de7b' }} />{onDuty} on duty</span>
            <span className="dchip"><i style={{ background: '#ffd02f' }} />{inSurgery} in surgery</span>
            <span className="dchip"><i style={{ background: '#2dbaf2' }} />{DEPARTMENTS.length} departments</span>
          </div>
        </div>
        {canEdit && <button className="dadd" onClick={openAdd}><Icon name="userplus" size={20} />Add New Staff Member</button>}
      </section>

      <div className="dtabrow">
        <div className="dtabs" role="tablist" aria-label="Staff sections">
          {TABS.map((t) => (
            <button key={t} role="tab" id={`tab-${t}`} aria-selected={tab === t} aria-controls="tabpanel" tabIndex={tab === t ? 0 : -1}
              onClick={() => setTab(t)}
              onKeyDown={(e) => {
                const i = TABS.indexOf(t)
                const nextTab = e.key === 'ArrowRight' ? TABS[(i + 1) % TABS.length] : e.key === 'ArrowLeft' ? TABS[(i + TABS.length - 1) % TABS.length] : null
                if (nextTab) { setTab(nextTab); document.getElementById(`tab-${nextTab}`)?.focus() }
              }}>
              {t}
            </button>
          ))}
        </div>
        {tab === 'Leave' && <button className="btn primary" onClick={() => setLeaveOpen(true)}><Icon name="plus" />Request Leave</button>}
      </div>

      <div id="tabpanel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'Nurses & Staff' && (
          <StaffTab data={staff} error={staffError} onRetry={() => void loadStaff()} onAdd={openAdd}
            onPassword={setPwFor} onSchedule={(m) => setForm({ member: m, mode: 'schedule', type: m.type })} onProfile={setProfile} />
        )}
        {tab === 'Attendance' && <AttendanceTab toast={tabToast} />}
        {tab === 'Leave' && <LeaveTab people={people} toast={tabToast} requestOpen={leaveOpen} onRequestClose={() => setLeaveOpen(false)} />}
        {tab === 'Doctors' && (
          <>
            <div className="dchips2" role="group" aria-label="Department">
              <button className="dept" aria-pressed={dept === ''} onClick={() => setDept('')}>All departments</button>
              {DEPARTMENTS.map((d) => (
                <button key={d} className="dept" aria-pressed={dept === d} onClick={() => setDept(d)}>{d}</button>
              ))}
            </div>

            <div className="dkey">
              <b>Appointment bar key:</b>
              <span><i style={{ background: '#1cc75e' }} />Confirmed</span>
              <span><i style={{ background: '#2dbbef' }} />Checked-In</span>
              <span><i style={{ background: '#ffca1a' }} />Scheduled</span>
            </div>

            {status === 'loading' && (
              <div className="dgrid" aria-busy="true" aria-label="Loading doctors">
                <div className="skel" style={{ height: 350 }} /><div className="skel" style={{ height: 350 }} /><div className="skel" style={{ height: 350 }} />
              </div>
            )}

            {status === 'error' && (
              <div className="empty err" role="alert">
                <b>Couldn't load doctors</b>
                {loadError} <button className="lnk" onClick={retry}>Try again</button>
              </div>
            )}

            {status === 'ready' && (
              <div className="dgrid">
                {visible.map((d) => (
                  <DoctorCard key={d.id} d={d} nowMin={nowMin}
                    onPassword={() => setPwFor(fromDoctor(d))}
                    onSchedule={() => setForm({ member: fromDoctor(d), mode: 'schedule', type: 'doctor' })}
                    onProfile={() => nav(`/doctors/${d.id}`)} />
                ))}
                {visible.length === 0 && doctors.length > 0 && (
                  <div className="empty" style={{ gridColumn: '1 / -1' }}>
                    <b>No doctors in {dept}.</b>
                    <button className="lnk" onClick={() => setDept('')}>Show all departments</button>
                  </div>
                )}
                {canEdit && <button className="addtile" onClick={openAdd}>
                  <span className="plus"><Icon name="plus" size={24} /></span>
                  <b>Add a team member</b>
                  <small>Assign a department and duty schedule</small>
                </button>}
              </div>
            )}
          </>
        )}
      </div>

      {form && (
        <MemberModal member={form.member} defaultType={form.type} mode={form.mode} onClose={() => setForm(null)} onSave={save}
          onDelete={form.member ? () => { setToDelete(form.member); setForm(null) } : undefined} />
      )}

      {pwFor && <PasswordModal name={pwFor.name} onClose={() => setPwFor(null)} onSave={savePassword} />}

      {profile && (
        <Modal title="Staff profile" onClose={() => setProfile(null)}>
          <div className="m-body">
            <div className="dhead" style={{ marginBottom: 18 }}>
              <span className="dava" style={{ background: avatarBg(profile.avatar, profile.department) }}>{personInitials(profile.name)}</span>
              <div className="dwho"><h3>{profile.name}</h3><p>{profile.title}</p></div>
              <span className={`dstat ${profile.status}`}><i />{STATUS_LABEL[profile.status]}</span>
            </div>
            <div className="kv">
              <div><small>Role</small><b>{TYPE_LABEL[profile.type]}</b></div>
              <div><small>Department</small><b>{profile.department}</b></div>
              <div><small>Experience</small><b>{profile.years_experience} {profile.years_experience === 1 ? 'year' : 'years'}</b></div>
              <div><small>Today's shift</small><b>{profile.shift_start} – {profile.shift_end}</b></div>
              <div><small>Phone</small><b>{profile.phone ?? '—'}</b></div>
              <div><small>Email</small><b className="brk">{profile.email ?? '—'}</b></div>
              {profileDoctor && <div><small>Appointments today</small><b>{profileDoctor.appointments.length}</b></div>}
            </div>
            {profileDoctor && profileDoctor.appointments.length > 0 && (
              <ul className="plist">
                {profileDoctor.appointments.map((x) => (
                  <li key={x.id}><time>{x.time}</time><b>{x.patient}</b><span className={`apill ${x.status}`}>{APPT_LABEL[x.status]}</span></li>
                ))}
              </ul>
            )}
            <div className="m-foot">
              <button className="btn ghost-b" onClick={() => setProfile(null)}>Close</button>
              {canEdit && <button className="btn primary" autoFocus onClick={() => { setForm({ member: profile, mode: 'full', type: profile.type }); setProfile(null) }}>Edit details</button>}
            </div>
          </div>
        </Modal>
      )}

      {toDelete && (
        <ConfirmDialog title="Remove staff member?" confirmLabel="Remove" busy={deleting} onConfirm={confirmDelete} onCancel={() => setToDelete(null)}>
          {toDelete.type === 'doctor'
            ? <>This permanently removes <b>{toDelete.name}</b> and their appointments. You can't undo this.</>
            : <>This permanently removes <b>{toDelete.name}</b> along with their attendance and leave records. You can't undo this.</>}
        </ConfirmDialog>
      )}

      {toast && (
        <div className={`toast ${toast.bad ? 'bad' : ''}`} role="status">
          {!toast.bad && <Icon name="check" />}{toast.text}
        </div>
      )}
    </>
  )
}
