import { useEffect, useState } from 'react'
import { accentFor } from '../lib/departments'
import { initials } from '../lib/format'
import { STATUS_LABEL, time12, toMin } from '../lib/appointments'
import type { Schedule, ScheduleAppt } from '../api'

const LEGEND: [string, string][] = [
  ['confirmed', 'Confirmed'], ['checked_in', 'Checked-In'], ['scheduled', 'Scheduled'], ['in_progress', 'In Progress'],
  ['completed', 'Completed'], ['leave', 'On leave'], ['open', 'Open walk-in slot'],
]

type Props = { schedule: Schedule | null; title: string; sub: string; onOpen: (id: number) => void; error?: string }

// "now" as minutes since midnight, refreshed every 30 seconds
function useNowMinutes() {
  const calc = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes() }
  const [m, setM] = useState(calc)
  useEffect(() => { const t = window.setInterval(() => setM(calc()), 30_000); return () => window.clearInterval(t) }, [])
  return m
}

export default function ScheduleBoard({ schedule, title, sub, onOpen, error }: Props) {
  const nowMin = useNowMinutes()
  const start = schedule ? toMin(schedule.axis.start) : 540
  const end = schedule ? toMin(schedule.axis.end) : 780
  const span = end - start
  const hours: number[] = []
  for (let m = start; m <= end; m += 60) hours.push(m)
  const pct = (m: number) => ((m - start) / span) * 100
  const hh = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  const showNow = !!schedule?.is_today && nowMin >= start && nowMin <= end

  const block = (a: ScheduleAppt) => (
    <button key={a.id} className={`blk ${a.status}`} onClick={() => onOpen(a.id)}
      style={{ left: `${pct(toMin(a.time))}%`, width: `${(45 / span) * 100}%` }}
      aria-label={`${a.patient}, ${time12(a.time)} to ${time12(a.end_time)}, ${STATUS_LABEL[a.status]}`}>
      <b>{a.patient}</b>
      <span>{a.time} – {a.end_time}</span>
      <em>{STATUS_LABEL[a.status]}</em>
    </button>
  )

  return (
    <section className="board" aria-label="Doctor schedule">
      <div className="board-h">
        <div><h2>{title}</h2><p>{sub}</p></div>
        <ul className="legend" aria-label="Colour key">
          {LEGEND.map(([k, l]) => <li key={k}><i className={`lg ${k}`} />{l}</li>)}
        </ul>
      </div>

      {error ? (
        <div className="empty err" role="alert"><b>Couldn’t load the schedule</b>{error}</div>
      ) : !schedule ? (
        <div className="skel" style={{ height: 200 }} aria-busy="true" aria-label="Loading schedule" />
      ) : schedule.doctors.length === 0 ? (
        <p className="empty"><b>No doctors yet.</b>Add doctors on the Doctors & Staff page first.</p>
      ) : (
        <div className="board-scroll">
          <div className="bgrid2">
            <div className="b-axis">
              <span />
              <div className="ticks" aria-hidden="true">
                {hours.map((m) => <span key={m} style={{ left: `${pct(m)}%` }}>{hh(m)}</span>)}
              </div>
              <span className="aft-h">Afternoon walk-ins</span>
            </div>
            <div className="b-rows">
              {showNow && (
                <div className="now" aria-hidden="true">
                  <div className="now-in" style={{ ['--x' as string]: `${pct(nowMin)}%` }}><span>Now {hh(nowMin)}</span><i /></div>
                </div>
              )}
              {schedule.doctors.map((d) => {
                const ac = accentFor(d.department)
                return (
                  <div key={d.id} className={`b-row ${d.on_leave ? 'leave' : ''}`}>
                    <div className="b-doc">
                      <span className="ava" style={{ background: `linear-gradient(135deg, ${ac.from}, ${ac.to})` }}>{initials(d.name.replace(/^Dr\.?\s*/, ''))}</span>
                      <div><b>{d.name}</b><small>{d.department}</small></div>
                    </div>
                    <div className="b-line">
                      {hours.slice(1, -1).map((m) => <i key={m} style={{ left: `${pct(m)}%` }} />)}
                      {d.on_leave ? <span className="lv">On leave today</span> : d.appointments.map(block)}
                    </div>
                    <div className="b-aft">
                      {d.on_leave ? (
                        <p className="muted">Not taking walk-ins</p>
                      ) : (
                        <>
                          <p><strong>{d.afternoon.open.length} open</strong> from 13:00</p>
                          <div className="chips2">
                            {d.afternoon.booked.map((a) => (
                              <button key={a.id} className={`slot booked ${a.status}`} onClick={() => onOpen(a.id)}
                                aria-label={`${a.patient} at ${time12(a.time)}, ${STATUS_LABEL[a.status]}`}>{a.time}</button>
                            ))}
                            {d.afternoon.open.map((t) => <span key={t} className="slot">{t}</span>)}
                            {d.afternoon.open.length === 0 && d.afternoon.booked.length === 0 && <span className="muted">No slots left</span>}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
