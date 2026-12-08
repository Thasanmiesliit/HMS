import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { api } from '../../api'
import type { AttAction, AttendanceDay, AttendanceRow, AttStatus } from '../../api'
import { Icon } from '../Icon'
import { useAccess } from '../../lib/access'
import Modal from '../Modal'
import { avatarBg, personInitials } from '../../lib/team'
import { clock12, todayISO } from '../../lib/format'
import { dmyDate, longDate } from '../../lib/appointments'

type Toast = (text: string, bad?: boolean) => void
export const ATT_LABEL: Record<AttStatus, string> = { present: 'Present', late: 'Late', absent: 'Absent', on_leave: 'On leave', not_marked: 'Not marked' }
const CHIPS: AttStatus[] = ['present', 'late', 'absent', 'on_leave', 'not_marked']
const ROLES = [{ v: '', l: 'Everyone' }, { v: 'doctor', l: 'Doctors' }, { v: 'nurse', l: 'Nurses' }, { v: 'attendant', l: 'Attendants' }, { v: 'staff', l: 'Other staff' }]

const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return t.toISOString().slice(0, 10)
}

export default function AttendanceTab({ toast }: { toast: Toast }) {
  const edit = useAccess().change('team')
  const today = todayISO()
  const [date, setDate] = useState(today)
  const [q, setQ] = useState('')
  const [dq, setDq] = useState('')
  const [kind, setKind] = useState('')
  const [status, setStatus] = useState<'' | AttStatus>('')
  const [data, setData] = useState<AttendanceDay | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [ask, setAsk] = useState<{ row: AttendanceRow; action: 'check_in' | 'check_out' } | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => { const t = window.setTimeout(() => setDq(q), 250); return () => window.clearTimeout(t) }, [q])

  const load = useCallback(() => {
    let live = true
    api.attendance({ date, status, kind, q: dq })
      .then((d) => { if (live) { setData(d); setError('') } })
      .catch((e) => { if (live) setError(e instanceof Error ? e.message : 'Failed to load attendance.') })
    return () => { live = false }
  }, [date, status, kind, dq])
  useEffect(() => load(), [load, tick])

  const isToday = date === today
  const future = date > today

  async function mark(row: AttendanceRow, action: AttAction, time?: string) {
    setBusy(`${row.kind}-${row.id}`)
    try {
      await api.markAttendance({ kind: row.kind, id: row.id, date, action, time })
      const verb = { check_in: 'checked in', check_out: 'checked out', absent: 'marked absent', clear: 'reset' }[action]
      toast(`${row.name} ${verb}`)
      setTick((t) => t + 1)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save.', true)
    } finally {
      setBusy('')
    }
  }
  // today: use the current time straight away; other days: ask which time
  const clockAction = (row: AttendanceRow, action: 'check_in' | 'check_out') => (isToday ? mark(row, action) : setAsk({ row, action }))

  const counts = data?.counts

  return (
    <>
      <section className="afilters" aria-label="Filters">
        <div className="datenav">
          <button className="dn" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day"><Icon name="chev" size={14} /></button>
          <input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Date" />
          <button className="dn next" onClick={() => setDate(addDays(date, 1))} disabled={date >= today} aria-label="Next day"><Icon name="chev" size={14} /></button>
          {!isToday && <button className="lnk" onClick={() => setDate(today)}>Today</button>}
        </div>
        <label className="pfield">
          <Icon name="search" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or department..." aria-label="Search team" autoComplete="off" />
        </label>
        <span className="psel">
          <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Role">
            {ROLES.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}
          </select>
          <Icon name="chev" size={16} />
        </span>
      </section>
      <div className="achips tchips" role="group" aria-label="Filter by attendance">
        <button aria-pressed={status === ''} onClick={() => setStatus('')}>All {counts?.all ?? 0}</button>
        {CHIPS.map((s) => <button key={s} aria-pressed={status === s} onClick={() => setStatus(s)}>{ATT_LABEL[s]} {counts?.[s] ?? 0}</button>)}
      </div>

      <section className="acard" style={{ marginTop: 18 }} aria-label={`Attendance for ${longDate(date)}`}>
        {error ? (
          <div className="empty err" role="alert"><b>Couldn’t load attendance</b>{error} <button className="lnk" onClick={() => setTick((t) => t + 1)}>Try again</button></div>
        ) : !data ? (
          <div className="skel" style={{ height: 260 }} aria-busy="true" aria-label="Loading attendance" />
        ) : (
          <>
            <div className="tcap att" aria-hidden="true"><span>Team member</span><span>Shift</span><span>Check in</span><span>Check out</span><span>Status</span><span className="r">Actions</span></div>
            <ul className="alist">
              {data.items.map((r) => {
                const key = `${r.kind}-${r.id}`
                const wait = busy === key
                return (
                  <li key={key} className="trow att" aria-busy={wait}>
                    <div className="who"><span className="ava tint" style={{ background: avatarBg(null, r.department) }}>{personInitials(r.name)}</span>
                      <div className="two"><b>{r.name}</b><small>{r.role} · {r.department}</small></div></div>
                    <div className="two"><b>{r.shift_start}</b><small>to {r.shift_end}</small></div>
                    <div className="tm">{r.check_in ? clock12(r.check_in) : '—'}</div>
                    <div className="tm">{r.check_out ? clock12(r.check_out) : '—'}</div>
                    <div><span className={`tpill ${r.status}`}><i />{ATT_LABEL[r.status]}</span></div>
                    <div className="acts">
                      {future || !edit ? null : r.status === 'on_leave' ? <small className="none">Approved leave</small> : (
                        <>
                          {(!r.check_in) && <button className="act m" disabled={wait} onClick={() => clockAction(r, 'check_in')} aria-label={`Check in ${r.name}`}>Check in</button>}
                          {r.check_in && !r.check_out && <button className="act m" disabled={wait} onClick={() => clockAction(r, 'check_out')} aria-label={`Check out ${r.name}`}>Check out</button>}
                          {!r.check_in && !r.absent && <button className="act c" disabled={wait} onClick={() => mark(r, 'absent')} aria-label={`Mark ${r.name} absent`}>Absent</button>}
                          {(r.check_in || r.absent) && <button className="act h" disabled={wait} onClick={() => mark(r, 'clear')} aria-label={`Reset ${r.name}`}>Reset</button>}
                        </>
                      )}
                    </div>
                  </li>
                )
              })}
              {data.items.length === 0 && <li className="empty"><b>No one matches.</b>Try another filter or search.</li>}
            </ul>
            <div className="afoot">
              <p className="meta" aria-live="polite">
                {future ? 'This day hasn’t happened yet.' : `Showing ${data.items.length} of ${data.counts.all} team members · ${isToday ? 'today' : dmyDate(date)} · late means after ${data.grace} minutes past shift start`}
              </p>
            </div>
          </>
        )}
      </section>

      {ask && (
        <TimeModal row={ask.row} action={ask.action} date={date}
          onClose={() => setAsk(null)}
          onSave={async (t) => { await mark(ask.row, ask.action, t); setAsk(null) }} />
      )}
    </>
  )
}

function TimeModal({ row, action, date, onClose, onSave }: { row: AttendanceRow; action: 'check_in' | 'check_out'; date: string; onClose: () => void; onSave: (t: string) => Promise<void> }) {
  const [t, setT] = useState(action === 'check_in' ? row.shift_start : row.shift_end)
  const [saving, setSaving] = useState(false)
  async function submit(e: FormEvent) { e.preventDefault(); if (!t) return; setSaving(true); await onSave(t); setSaving(false) }
  return (
    <Modal title={action === 'check_in' ? 'Check-in time' : 'Check-out time'} subtitle={`${row.name} · ${dmyDate(date)}`} icon={<Icon name="clock" size={22} />} tint="linear-gradient(135deg, #1fb5f0, #3b6ff0)" small onClose={onClose} locked={saving}>
      <form className="m-body" onSubmit={submit}>
        <div className="form"><div className="full"><label htmlFor="att-t">Time</label><input id="att-t" type="time" value={t} onChange={(e) => setT(e.target.value)} autoFocus required /></div></div>
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving}><Icon name="check" size={16} />Save</button>
        </div>
      </form>
    </Modal>
  )
}
