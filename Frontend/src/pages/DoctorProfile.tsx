import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import type { ApptStatus, Doctor, DoctorInput, DoctorProfile as Data, ProfileAppt } from '../api'
import { Icon } from '../components/Icon'
import StatusPill from '../components/StatusPill'
import MemberModal from '../components/MemberModal'
import { useApptActions } from '../components/useApptActions'
import { APPT_EVENT, STATUS_LABEL as APPT_LABEL, time12 } from '../lib/appointments'
import { STATUS_LABEL, avatarBg, fromDoctor, personInitials } from '../lib/team'
import type { MemberInput, MemberType } from '../lib/team'
import { growBars, reveal } from '../lib/motion'
import { useAccess } from '../lib/access'

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const localDate = (iso: string) => new Date(iso + 'T00:00:00')
const longDay = (iso: string) => localDate(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
const shortDate = (iso: string) => localDate(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

// colours of the bars on the timeline, one per status
const LEGEND: ApptStatus[] = ['confirmed', 'checked_in', 'scheduled']

function Timeline({ data }: { data: Data }) {
  const { doctor: d, appointments: list, today } = data
  const shiftS = toMin(d.shift_start), shiftE = toMin(d.shift_end)
  // the timeline covers the whole shift, and stretches if a visit falls outside it
  const starts = list.map((a) => toMin(a.time)), ends = list.map((a) => toMin(a.end_time))
  const axisS = Math.floor(Math.min(shiftS, ...starts) / 60) * 60
  const axisE = Math.ceil(Math.max(shiftE, ...ends) / 60) * 60
  const total = axisE - axisS
  const pct = (m: number) => ((m - axisS) / total) * 100
  const step = total / 60 > 6 ? 2 : 1
  const ticks: { text: string; left: number }[] = []
  for (let m = axisS; m <= axisE; m += 60) if (((m - axisS) / 60) % step === 0 || m === axisE) ticks.push({ text: hhmm(m), left: pct(m) })
  const extra = (['in_progress', 'completed'] as ApptStatus[]).filter((s) => list.some((a) => a.status === s))
  const aria = list.length ? list.map((a) => `${a.patient} ${a.time} to ${a.end_time}, ${APPT_LABEL[a.status]}`).join('; ') : 'No appointments today'

  return (
    <>
      <div className="dpf-ticks" aria-hidden="true">
        {ticks.map((t, i) => <span key={t.text} style={{ left: `${t.left}%` }} className={i === 0 ? 'l' : i === ticks.length - 1 ? 'r' : ''}>{t.text}</span>)}
      </div>
      <div className={`dpf-track ${today.works_today ? '' : 'off'}`} role="img" aria-label={`Timeline ${hhmm(axisS)} to ${hhmm(axisE)}. ${aria}`}>
        {shiftS > axisS && <i className="dpf-away" style={{ left: 0, width: `${pct(shiftS)}%` }} />}
        {shiftE < axisE && <i className="dpf-away" style={{ left: `${pct(shiftE)}%`, right: 0 }} />}
        {ticks.slice(1, -1).map((t) => <i key={t.text} className="dpf-hour" style={{ left: `${t.left}%` }} />)}
        {list.map((a) => (
          <div key={a.id} className={`dpf-blk ${a.status}`} data-grow style={{ left: `${pct(toMin(a.time))}%`, width: `${((toMin(a.end_time) - toMin(a.time)) / total) * 100}%` }} title={`${a.patient} · ${a.time} – ${a.end_time} · ${APPT_LABEL[a.status]}`}>
            <b>{a.patient}</b><small>{a.time} – {a.end_time}</small>
          </div>
        ))}
        {!today.works_today && <span className="dpf-offmsg">Not working today</span>}
      </div>
      <ul className="dpf-legend">
        {[...LEGEND, ...extra].map((s) => <li key={s}><i className={`lg ${s}`} />{APPT_LABEL[s]}</li>)}
      </ul>
    </>
  )
}

export default function DoctorProfile() {
  const canEdit = useAccess().change('team')
  const { id } = useParams()
  const did = /^\d+$/.test(id ?? '') ? Number(id) : 0
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [missing, setMissing] = useState(false)
  const [editing, setEditing] = useState(false)
  const [tick, setTick] = useState(0)
  const page = useRef<HTMLDivElement>(null)
  const first = useRef(true)

  const load = useCallback(() => {
    if (!did) { setMissing(true); return }
    api.doctorProfile(did).then((d) => { setData(d); setError(''); setMissing(false) }, (e) => {
      const msg = e instanceof Error ? e.message : 'Could not load this profile.'
      if (msg === 'Doctor not found') { setMissing(true); setData(null) } else setError(msg)
    })
  }, [did])
  const act = useApptActions(load, data?.today.date ?? new Date().toISOString().slice(0, 10))

  useEffect(() => {
    first.current = true
    setData(null); setMissing(false); setError('')
    load()
    const t = window.setInterval(load, 60000)
    window.addEventListener('focus', load)
    window.addEventListener(APPT_EVENT, load)
    return () => { window.clearInterval(t); window.removeEventListener('focus', load); window.removeEventListener(APPT_EVENT, load) }
  }, [load, tick])

  useEffect(() => {
    if (!data || !first.current || !page.current) return
    first.current = false
    reveal(page.current.querySelectorAll('[data-reveal]'))
    growBars(page.current.querySelectorAll<HTMLElement>('[data-grow]'), 450)
  }, [data])

  const doctorAsMember = useMemo(() => (data ? fromDoctor({ ...data.doctor, appointments: [] } as Doctor) : null), [data])

  if (missing) {
    return (
      <div className="empty err" role="alert"><b>Doctor not found</b>This profile doesn’t exist any more. <Link className="lnk" to="/doctors">Back to Doctors &amp; Staff</Link></div>
    )
  }
  if (!data) {
    return error
      ? <div className="empty err" role="alert"><b>Couldn’t load this profile</b>{error} <button className="lnk" onClick={() => setTick((t) => t + 1)}>Try again</button></div>
      : <p className="meta" role="status">Loading profile…</p>
  }

  const { doctor: d, appointments, next, week, today } = data
  const book = () => act.book(null, d.id)
  const dim = (iso: string) => ({ long: longDay(iso), short: shortDate(iso) })

  async function save(_type: MemberType, input: MemberInput) {
    await api.updateDoctor(d.id, input as DoctorInput)
    setEditing(false)
    act.say(`Saved changes to ${input.name}`)
    load()
  }

  return (
    <div className="dpf" ref={page}>
      <section className="pbanner dpf-banner" data-reveal>
        <svg className="beat" viewBox="0 0 560 120" preserveAspectRatio="none" aria-hidden="true">
          <path pathLength="1" d="M0 78 H330 l12 -9 l12 9 H410 l14 8 l16 -72 l18 100 l14 -36 H520 l10 -10 l12 10 H560" />
        </svg>
        <div className="dtxt">
          <div className="eyebrow"><Link to="/doctors">Doctors &amp; Staff</Link> › {d.name}</div>
          <h1>Doctor Profile</h1>
          <p className="dpf-sub">View the schedule, details, and appointments for this team member.</p>
        </div>
        <div className="dpf-bacts">
          <Link className="btn line" to="/doctors"><span className="dpf-back"><Icon name="chev" size={16} /></span>Back to Doctors &amp; Staff</Link>
          <button className="btn primary" onClick={book}><Icon name="plus" size={16} />Schedule Appointment</button>
        </div>
      </section>

      <div className="dpf-cols">
        <div className="dpf-col dpf-left">
          <article className="dpf-card dpf-id" data-reveal>
            <span className="dpf-ava" style={{ background: avatarBg(d.avatar, d.department) }} aria-hidden="true">{personInitials(d.name)}</span>
            <h2>{d.name}</h2>
            <p>{d.title} · {d.years_experience} {d.years_experience === 1 ? 'year' : 'years'}</p>
            <span className={`dstat ${d.status}`}><i />{STATUS_LABEL[d.status]}</span>
            <div className="dpf-dept">{d.department} Department</div>
            <hr />
            <button className="dpf-b1" onClick={book}>Schedule Appointment</button>
            {canEdit && <button className="dpf-b2" onClick={() => setEditing(true)}>Edit Profile</button>}
          </article>

          <article className="dpf-card dpf-next" data-reveal>
            <small>Next appointment</small>
            {next ? (
              <>
                <div className="dpf-nrow"><strong>{time12(next.time)}</strong><StatusPill status={next.status} /></div>
                <b>{next.patient}</b>
                <span>{dim(next.date).short} · {d.department}</span>
              </>
            ) : <p className="dpf-none">No upcoming appointments.</p>}
          </article>
        </div>

        <div className="dpf-col dpf-right">
          <article className="dpf-card" data-reveal>
            <h2>Today’s schedule</h2>
            <p className="dpf-meta">{dim(today.date).long} · Shift {d.shift_start} – {d.shift_end}{today.works_today ? '' : ' · Day off'}</p>
            <Timeline data={data} />
          </article>

          <article className="dpf-card" data-reveal>
            <header><h2>Appointments today</h2><Link className="dpf-all" to="/appointments/all">View all appointments ›</Link></header>
            {appointments.length === 0 ? (
              <p className="dpf-none">No appointments today.</p>
            ) : (
              <ul className="dpf-list">
                {appointments.map((a: ProfileAppt) => {
                  const open = a.status !== 'completed' && a.status !== 'cancelled'
                  return (
                    <li key={a.id}>
                      <span className="dpf-pt"><span className="dpf-pav" aria-hidden="true">{personInitials(a.patient)}</span><b>{a.patient}</b></span>
                      <span className="dpf-when"><b>{time12(a.time)}</b><small>{dim(a.date).short}</small></span>
                      <StatusPill status={a.status} />
                      <span className="dpf-ab">
                        {open && <button onClick={() => void act.openById(a.id)} aria-label={`Reschedule ${a.patient}`}>Reschedule</button>}
                        <button onClick={() => void act.historyById(a.id)} aria-label={`History of ${a.patient}`}>History</button>
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="dpf-foot">Showing {appointments.length} of {appointments.length} appointment{appointments.length === 1 ? '' : 's'} today</p>
          </article>

          <article className="dpf-card" data-reveal>
            <h2>Professional details</h2>
            <dl className="dpf-grid">
              <div><dt>Position</dt><dd>{d.title}</dd></div>
              <div><dt>Department</dt><dd>{d.department}</dd></div>
              <div><dt>Experience</dt><dd>{d.years_experience} {d.years_experience === 1 ? 'year' : 'years'}</dd></div>
              <div><dt>Shift</dt><dd>{d.shift_start} – {d.shift_end}</dd></div>
              <div><dt>Phone</dt><dd>{d.phone ?? '—'}</dd></div>
              <div><dt>Email</dt><dd className="brk">{d.email ?? '—'}</dd></div>
            </dl>
          </article>
        </div>
      </div>

      <article className="dpf-card dpf-week" data-reveal>
        <h2>Weekly availability</h2>
        <p className="dpf-meta">Regular shift pattern</p>
        <ul>
          {week.map((w) => (
            <li key={w.day} className={`${w.works ? '' : 'off'} ${w.today ? 'today' : ''}`}>
              <div><span>{w.day}</span>{w.today && <em>Today</em>}</div>
              <b>{w.works ? `${w.start} – ${w.end}` : 'Off'}</b>
              {w.works && <i data-grow style={{ width: '100%' }} />}
            </li>
          ))}
        </ul>
      </article>

      {editing && doctorAsMember && <MemberModal member={doctorAsMember} mode="full" onClose={() => setEditing(false)} onSave={save} />}
      {act.ui}
    </div>
  )
}
