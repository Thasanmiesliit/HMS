import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api'
import type { LeavePage, LeaveRequest, LeaveStatus } from '../../api'
import { Icon } from '../Icon'
import { useAccess } from '../../lib/access'
import ConfirmDialog from '../ConfirmDialog'
import Pagination from '../Pagination'
import LeaveModal, { LEAVE_LABEL } from './LeaveModal'
import type { Person } from './LeaveModal'
import { avatarBg, personInitials } from '../../lib/team'
import { todayISO } from '../../lib/format'
import { dmyDate } from '../../lib/appointments'

type Toast = (text: string, bad?: boolean) => void
const STATUS_LABEL: Record<LeaveStatus, string> = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected', cancelled: 'Cancelled' }
const ORDER: LeaveStatus[] = ['pending', 'approved', 'rejected', 'cancelled']

export default function LeaveTab({ people, toast, requestOpen, onRequestClose }: { people: Person[]; toast: Toast; requestOpen: boolean; onRequestClose: () => void }) {
  const edit = useAccess().change('team')
  const today = todayISO()
  const [status, setStatus] = useState<'' | LeaveStatus>('')
  const [q, setQ] = useState('')
  const [dq, setDq] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<LeavePage | null>(null)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  const [busy, setBusy] = useState(0)
  const [confirm, setConfirm] = useState<{ row: LeaveRequest; to: 'rejected' | 'cancelled' } | null>(null)

  useEffect(() => { const t = window.setTimeout(() => { setDq(q); setPage(1) }, 250); return () => window.clearTimeout(t) }, [q])
  const load = useCallback(() => {
    let live = true
    api.listLeave({ status, q: dq, page })
      .then((d) => { if (live) { setData(d); setError(''); if (d.page !== page) setPage(d.page) } })
      .catch((e) => { if (live) setError(e instanceof Error ? e.message : 'Failed to load leave requests.') })
    return () => { live = false }
  }, [status, dq, page])
  useEffect(() => load(), [load, tick])

  async function decide(row: LeaveRequest, to: 'approved' | 'rejected' | 'cancelled') {
    setBusy(row.id)
    try {
      await api.setLeaveStatus(row.id, to)
      toast(`${row.person_name}’s leave ${to}`)
      setTick((t) => t + 1)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not update.', true)
    } finally {
      setBusy(0)
      setConfirm(null)
    }
  }

  const c = data?.counts
  return (
    <>
      <section className="afilters" aria-label="Filters">
        <label className="pfield">
          <Icon name="search" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name..." aria-label="Search leave requests" autoComplete="off" />
        </label>
        <div className="achips" role="group" aria-label="Filter by status">
          <button aria-pressed={status === ''} onClick={() => { setStatus(''); setPage(1) }}>All {c?.all ?? 0}</button>
          {ORDER.map((s) => <button key={s} aria-pressed={status === s} onClick={() => { setStatus(s); setPage(1) }}>{STATUS_LABEL[s]} {c?.[s] ?? 0}</button>)}
        </div>
        {data && <span className="away"><i />{data.away_today} away today</span>}
      </section>

      <section className="acard" style={{ marginTop: 18 }} aria-label="Leave requests">
        {error ? (
          <div className="empty err" role="alert"><b>Couldn’t load leave requests</b>{error} <button className="lnk" onClick={() => setTick((t) => t + 1)}>Try again</button></div>
        ) : !data ? (
          <div className="skel" style={{ height: 260 }} aria-busy="true" aria-label="Loading leave requests" />
        ) : (
          <>
            <div className="tcap lvr" aria-hidden="true"><span>Team member</span><span>Type</span><span>Dates</span><span>Reason</span><span>Status</span><span className="r">Actions</span></div>
            <ul className="alist">
              {data.items.map((r) => {
                const live = r.status === 'pending' || (r.status === 'approved' && r.to_date >= today)
                return (
                  <li key={r.id} className="trow lvr" aria-busy={busy === r.id}>
                    <div className="who"><span className="ava tint" style={{ background: avatarBg(null, r.department) }}>{personInitials(r.person_name)}</span>
                      <div className="two"><b>{r.person_name}</b><small>{r.role} · {r.department}</small></div></div>
                    <div><span className={`ltype ${r.leave_type}`}>{LEAVE_LABEL[r.leave_type]}</span></div>
                    <div className="two"><b>{dmyDate(r.from_date)}{r.to_date !== r.from_date ? ` – ${dmyDate(r.to_date)}` : ''}</b><small>{r.days} {r.days === 1 ? 'day' : 'days'}</small></div>
                    <div className="reason" title={r.reason}>{r.reason}</div>
                    <div><span className={`tpill lvs-${r.status}`}><i />{STATUS_LABEL[r.status]}</span></div>
                    <div className="acts">
                      {edit && r.status === 'pending' && <>
                        <button className="act m" disabled={busy === r.id} onClick={() => decide(r, 'approved')} aria-label={`Approve ${r.person_name}’s leave`}>Approve</button>
                        <button className="act c" disabled={busy === r.id} onClick={() => setConfirm({ row: r, to: 'rejected' })} aria-label={`Reject ${r.person_name}’s leave`}>Reject</button>
                      </>}
                      {edit && live && <button className="act h" disabled={busy === r.id} onClick={() => setConfirm({ row: r, to: 'cancelled' })} aria-label={`Cancel ${r.person_name}’s leave`}>Cancel</button>}
                    </div>
                  </li>
                )
              })}
              {data.items.length === 0 && <li className="empty"><b>No leave requests{status ? ` that are ${status}` : ''}.</b>Use “Request Leave” to add one.</li>}
            </ul>
            <div className="afoot">
              <p className="meta" aria-live="polite">Showing {data.items.length} of {data.total} {data.total === 1 ? 'request' : 'requests'}</p>
              <Pagination page={data.page} pages={data.pages} onPage={setPage} />
            </div>
          </>
        )}
      </section>

      {requestOpen && (
        <LeaveModal people={people} onClose={onRequestClose}
          onSave={async (b) => { await api.requestLeave(b); onRequestClose(); toast('Leave request sent for approval'); setStatus(''); setPage(1); setTick((t) => t + 1) }} />
      )}

      {confirm && (
        <ConfirmDialog title={confirm.to === 'rejected' ? 'Reject this request?' : 'Cancel this leave?'} confirmLabel={confirm.to === 'rejected' ? 'Reject' : 'Cancel leave'}
          cancelLabel="Keep it" busyLabel="Saving…" busy={busy === confirm.row.id} onConfirm={() => decide(confirm.row, confirm.to)} onCancel={() => setConfirm(null)}>
          {confirm.to === 'rejected'
            ? <>This rejects <b>{confirm.row.person_name}</b>’s request for {dmyDate(confirm.row.from_date)}. It can’t be changed afterwards.</>
            : <>This cancels <b>{confirm.row.person_name}</b>’s leave starting {dmyDate(confirm.row.from_date)}.</>}
        </ConfirmDialog>
      )}
    </>
  )
}
