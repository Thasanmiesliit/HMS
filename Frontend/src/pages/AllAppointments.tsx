import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import type { Doctor, ApptPage, ApptStatus } from '../api'
import { Icon } from '../components/Icon'
import Pagination from '../components/Pagination'
import StatusPill from '../components/StatusPill'
import { useApptActions } from '../components/useApptActions'
import { initials, todayISO } from '../lib/format'
import { STATUS_LABEL, STATUS_ORDER, isFinal, time12, usDate } from '../lib/appointments'

const PAGE = 10

export default function AllAppointments() {
  const today = todayISO()
  const [params] = useSearchParams()
  const startDate = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') ?? '') ? (params.get('date') as string) : today

  const [date, setDate] = useState(startDate)
  const [status, setStatus] = useState<'' | ApptStatus>('')
  const [doctorId, setDoctorId] = useState('')
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [page, setPage] = useState(1)
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [data, setData] = useState<ApptPage | null>(null)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const reload = useCallback(() => setRefresh((n) => n + 1), [])
  const act = useApptActions(reload, date && date >= today ? date : today)

  useEffect(() => { api.listDoctors().then(setDoctors, () => {}) }, [])
  useEffect(() => {
    const t = window.setTimeout(() => { setDebounced(query); setPage(1) }, 250)
    return () => window.clearTimeout(t)
  }, [query])

  useEffect(() => {
    let stale = false
    api.listAppointments({ date, status, doctor_id: doctorId, q: debounced, page, limit: PAGE }).then(
      (r) => { if (stale) return; setData(r); setError(''); if (r.page !== page) setPage(r.page) },
      (e) => { if (!stale) setError(e instanceof Error ? e.message : 'Failed to load appointments.') })
    return () => { stale = true }
  }, [date, status, doctorId, debounced, page, refresh])

  const counts = data?.counts
  const when = !date ? '' : date === today ? 'today' : `on ${usDate(date)}`

  return (
    <>
      <section className="pbanner">
        <svg className="beat" viewBox="0 0 560 120" preserveAspectRatio="none" aria-hidden="true">
          <path pathLength="1" d="M0 78 H330 l12 -9 l12 9 H410 l14 8 l16 -72 l18 100 l14 -36 H520 l10 -10 l12 10 H560" />
        </svg>
        <div className="dtxt">
          <div className="eyebrow">Appointments › All active</div>
          <h1>All Appointments</h1>
        </div>
        <div className="bbtns">
          <Link className="btn line" to="/appointments"><Icon name="chev" size={14} />Back to Appointments</Link>
          <button className="btn primary" onClick={() => act.book(null)}><Icon name="plus" />Schedule Appointment</button>
        </div>
      </section>

      <section className="afilters" aria-label="Filters">
        <label className="pfield">
          <Icon name="search" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search patient or doctor..." aria-label="Search patient or doctor" autoComplete="off" />
        </label>
        <div className="achips" role="group" aria-label="Filter by status">
          <button aria-pressed={status === ''} onClick={() => { setStatus(''); setPage(1) }}>All {counts?.all ?? 0}</button>
          {STATUS_ORDER.map((s) => (
            <button key={s} aria-pressed={status === s} onClick={() => { setStatus(s); setPage(1) }}>{STATUS_LABEL[s]} {counts?.[s] ?? 0}</button>
          ))}
        </div>
        <span className="psel">
          <select value={doctorId} onChange={(e) => { setDoctorId(e.target.value); setPage(1) }} aria-label="Doctor">
            <option value="">All doctors</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <Icon name="chev" size={16} />
        </span>
        <span className="dfield">
          <input type="date" value={date} onChange={(e) => { setDate(e.target.value); setPage(1) }} aria-label="Date" />
          {date && <button className="lnk" onClick={() => { setDate(''); setPage(1) }}>All dates</button>}
        </span>
      </section>

      <section className="acard" style={{ marginTop: 20 }} aria-label="Appointment list">
        {error ? (
          <div className="empty err" role="alert"><b>Couldn’t load appointments</b>{error} <button className="lnk" onClick={reload}>Try again</button></div>
        ) : !data ? (
          <div className="skel" style={{ height: 260 }} aria-busy="true" aria-label="Loading appointments" />
        ) : (
          <>
            <div className="acap full" aria-hidden="true"><span>Patient</span><span>Doctor</span><span>Date &amp; time</span><span>Status</span><span className="r">Actions</span></div>
            <ul className="alist">
              {data.items.map((a) => {
                const final = isFinal(a.status)
                return (
                  <li key={a.id} className="arow full">
                    <div className="who"><span className={`ava g${a.patient_id % 3}`}>{initials(a.patient_name)}</span><b>{a.patient_name}</b></div>
                    <div className="two"><b>{a.doctor_name}</b><small>{a.department}</small></div>
                    <div className="two"><b>{time12(a.time)}</b><small>{usDate(a.date)}</small></div>
                    <div><StatusPill status={a.status} /></div>
                    <div className="acts">
                      {final
                        ? <button className="act h" onClick={() => act.edit(a)} aria-label={`View ${a.patient_name}, ${time12(a.time)}`}>View</button>
                        : <button className="act h" onClick={() => act.edit(a)} aria-label={`Reschedule ${a.patient_name}, ${time12(a.time)}`}>Reschedule</button>}
                      <button className="act h" onClick={() => act.history(a)} aria-label={`History of ${a.patient_name}`}>History</button>
                      {!final && <button className="act c" onClick={() => act.askCancel(a)} aria-label={`Cancel ${a.patient_name}, ${time12(a.time)}`}>Cancel</button>}
                    </div>
                  </li>
                )
              })}
              {data.items.length === 0 && (
                <li className="empty"><b>No appointments match.</b>Try another date, status or search, or <button className="lnk" onClick={() => act.book(null)}>schedule one</button>.</li>
              )}
            </ul>
            <div className="afoot">
              <p className="meta" aria-live="polite">Showing {data.items.length} of {data.total} {data.total === 1 ? 'appointment' : 'appointments'} {when}</p>
              <Pagination page={data.page} pages={data.pages} onPage={setPage} />
            </div>
          </>
        )}
      </section>
      {act.ui}
    </>
  )
}
