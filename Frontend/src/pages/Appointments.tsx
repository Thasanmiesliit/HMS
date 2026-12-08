import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import type { Appointment, ApptPage, ApptStatus, ApptSummary, CalendarDay, Schedule } from '../api'
import { Icon } from '../components/Icon'
import Calendar from '../components/Calendar'
import ScheduleBoard from '../components/ScheduleBoard'
import RowMenu from '../components/RowMenu'
import StatusPill from '../components/StatusPill'
import { useApptActions } from '../components/useApptActions'
import { initials, todayISO } from '../lib/format'
import { PRIMARY, STATUS_LABEL, STATUS_ORDER, bannerDate, isFinal, monthName, shortDay, time12, usDate } from '../lib/appointments'

const SHOWN = 3 // rows in the "All Active Appointments" card; "View all" opens the full list

export default function Appointments() {
  const today = todayISO()
  const [selected, setSelected] = useState(today)
  const [status, setStatus] = useState<'' | ApptStatus>('')
  const [refresh, setRefresh] = useState(0)
  const reload = useCallback(() => setRefresh((n) => n + 1), [])
  const act = useApptActions(reload, selected < today ? today : selected)
  // the Dashboard's "New Appointment" button opens this page with ?new=1
  const [params, setParams] = useSearchParams()
  const bookRef = useRef(act.book)
  bookRef.current = act.book
  useEffect(() => {
    if (params.get('new') === '1') { bookRef.current(null); setParams({}, { replace: true }) }
  }, [params, setParams])

  const [summary, setSummary] = useState<ApptSummary | null>(null)
  const [list, setList] = useState<ApptPage | null>(null)
  const [listError, setListError] = useState('')
  const [schedule, setSchedule] = useState<Schedule | null>(null)
  const [schedError, setSchedError] = useState('')
  const [calDays, setCalDays] = useState<CalendarDay[]>([])

  const year = Number(selected.slice(0, 4))
  const month = Number(selected.slice(5, 7))
  const monthKey = selected.slice(0, 7)

  useEffect(() => {
    let stale = false
    api.apptSummary().then((s) => !stale && setSummary(s), () => {})
    return () => { stale = true }
  }, [refresh])

  useEffect(() => {
    let stale = false
    api.apptCalendar(monthKey).then((d) => !stale && setCalDays(d), () => !stale && setCalDays([]))
    return () => { stale = true }
  }, [monthKey, refresh])

  useEffect(() => {
    let stale = false
    api.listAppointments({ date: selected, status, doctor_id: '', q: '', page: 1, limit: SHOWN }).then(
      (r) => { if (!stale) { setList(r); setListError('') } },
      (e) => { if (!stale) setListError(e instanceof Error ? e.message : 'Failed to load appointments.') })
    return () => { stale = true }
  }, [selected, status, refresh])

  useEffect(() => {
    let stale = false
    setSchedule(null)
    api.apptSchedule(selected).then(
      (s) => { if (!stale) { setSchedule(s); setSchedError('') } },
      (e) => { if (!stale) setSchedError(e instanceof Error ? e.message : 'Failed to load the schedule.') })
    return () => { stale = true }
  }, [selected, refresh])

  // moving to another month keeps the same day number where possible
  function moveMonth(delta: number) {
    const d = new Date(Date.UTC(year, month - 1 + delta, 1))
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
    const day = Math.min(Number(selected.slice(8)), last)
    setSelected(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`)
  }

  const isToday = selected === today
  const counts = list?.counts
  const totalDay = counts?.all ?? 0
  const openSlots = schedule?.open_total ?? 0
  const dayWord = isToday ? 'today' : usDate(selected)

  const row = (a: Appointment) => {
    const step = PRIMARY[a.status]
    const final = isFinal(a.status)
    return (
      <li key={a.id} className="arow">
        <div className="who">
          <span className={`ava g${a.patient_id % 3}`}>{initials(a.patient_name)}</span>
          <b>{a.patient_name}</b>
        </div>
        <div className="two"><b>{a.doctor_name}</b><small>{a.department}</small></div>
        <div className="two"><b>{time12(a.time)}</b><small>{usDate(a.date)}</small></div>
        <div><StatusPill status={a.status} /></div>
        <div className="acts">
          <button className="act main" onClick={() => (step ? act.advance(a) : act.edit(a))}
            aria-label={`${step ? step.label : 'View'}: ${a.patient_name}, ${time12(a.time)}`}>{step ? step.label : 'View'}</button>
          <RowMenu label={`More actions for ${a.patient_name}`}
            items={final
              ? [{ label: 'View details', onClick: () => act.edit(a) }, { label: 'Patient history', onClick: () => act.history(a) }]
              : [{ label: 'Reschedule', onClick: () => act.edit(a) }, { label: 'Patient history', onClick: () => act.history(a) },
                 { label: 'Cancel appointment', danger: true, onClick: () => act.askCancel(a) }]} />
        </div>
      </li>
    )
  }

  return (
    <>
      <section className="pbanner">
        <svg className="beat" viewBox="0 0 560 120" preserveAspectRatio="none" aria-hidden="true">
          <path pathLength="1" d="M0 78 H330 l12 -9 l12 9 H410 l14 8 l16 -72 l18 100 l14 -36 H520 l10 -10 l12 10 H560" />
        </svg>
        <div className="dtxt">
          <div className="eyebrow">{bannerDate(today)} · Schedule</div>
          <h1>Appointment Management</h1>
          <div className="dchips">
            <span className="dchip"><i style={{ background: '#2ee59d' }} />{summary ? `${summary.today_total} ${summary.today_total === 1 ? 'appointment' : 'appointments'} today` : 'Loading…'}</span>
            <span className="dchip"><i style={{ background: '#11d8cc' }} />{summary ? `${summary.open_slots} slots open for afternoon walk-ins` : '— slots open'}</span>
            <span className="dchip"><i style={{ background: '#38bdf8' }} />{summary ? (summary.next_up ? `Next up: ${summary.next_up.patient} at ${summary.next_up.time}` : 'No more visits waiting today') : 'Next up: —'}</span>
          </div>
        </div>
        <button className="btn primary pbtn" onClick={() => act.book(null)}><Icon name="calplus" />Schedule Appointment</button>
      </section>

      <div className="acols">
        <section className="acard" aria-label="Calendar">
          <Calendar year={year} month={month} selected={selected} today={today} days={calDays} onSelect={setSelected} onMonth={moveMonth} />
          <div className="infobox">
            <b>{isToday ? 'Today’s Schedule Info' : `Schedule for ${shortDay(selected)}`}</b>
            <p>{counts ? `${totalDay} total ${totalDay === 1 ? 'appointment' : 'appointments'} scheduled for ${dayWord}.` : 'Loading…'}</p>
            <p>{schedule ? `${openSlots} slots open for afternoon walk-ins.` : ''}</p>
          </div>
        </section>

        <section className="acard" aria-label="Appointments for the chosen day">
          <h2>All Active Appointments</h2>
          <div className="achips" role="group" aria-label="Filter by status">
            <button aria-pressed={status === ''} onClick={() => setStatus('')}>All {counts?.all ?? 0}</button>
            {STATUS_ORDER.map((s) => (
              <button key={s} aria-pressed={status === s} onClick={() => setStatus(s)}>{STATUS_LABEL[s]} {counts?.[s] ?? 0}</button>
            ))}
          </div>
          {listError ? (
            <div className="empty err" role="alert"><b>Couldn’t load appointments</b>{listError} <button className="lnk" onClick={reload}>Try again</button></div>
          ) : !list ? (
            <div className="skel" style={{ height: 180, marginTop: 14 }} aria-busy="true" aria-label="Loading appointments" />
          ) : (
            <>
              <div className="acap" aria-hidden="true"><span>Patient</span><span>Doctor</span><span>Date &amp; time</span><span>Status</span><span /></div>
              <ul className="alist">
                {list.items.map(row)}
                {list.items.length === 0 && (
                  <li className="empty"><b>{status ? `No ${STATUS_LABEL[status].toLowerCase()} appointments ${dayWord}.` : `No appointments ${dayWord}.`}</b>
                    <button className="lnk" onClick={() => act.book(null)}>Schedule one</button></li>
                )}
              </ul>
              <div className="afoot">
                <p className="meta" aria-live="polite">Showing {list.items.length} of {list.total} {list.total === 1 ? 'appointment' : 'appointments'} {dayWord}</p>
                <Link className="lnk plain" to={`/appointments/all?date=${selected}`}>View all ›</Link>
              </div>
            </>
          )}
        </section>
      </div>

      <ScheduleBoard schedule={schedule} error={schedError} onOpen={act.openById}
        title={isToday ? 'Doctor schedule, today' : `Doctor schedule, ${shortDay(selected)}`}
        sub="Each row is a doctor. Appointments sit where they fall in the day." />

      <p className="sr-only" aria-live="polite">{monthName(month)} {year}</p>
      {act.ui}
    </>
  )
}
