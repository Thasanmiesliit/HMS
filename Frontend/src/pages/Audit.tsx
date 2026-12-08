import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import type { AuditPage } from '../api'
import { Icon } from '../components/Icon'
import Pagination from '../components/Pagination'
import ConfirmDialog from '../components/ConfirmDialog'
import { actionLabel, actionTone, auditDate, auditTime } from '../lib/audit'
import { reveal } from '../lib/motion'

type Ask = 'all' | 'older' | null

export default function Audit() {
  const [user, setUser] = useState('')
  const [date, setDate] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<AuditPage | null>(null)
  const [error, setError] = useState('')
  const [menu, setMenu] = useState(false)
  const [ask, setAsk] = useState<Ask>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const wrap = useRef<HTMLDivElement>(null)
  const menuBox = useRef<HTMLDivElement>(null)
  const first = useRef(true)

  const load = useCallback(() => {
    api.audit({ user, date, page }).then((d) => {
      // if rows were deleted and this page no longer exists, step back
      if (d.page > d.pages) setPage(d.pages); else { setData(d); setError('') }
    }, (e) => setError(e instanceof Error ? e.message : 'Could not load the audit logs.'))
  }, [user, date, page])

  useEffect(() => {
    load()
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [load])

  useEffect(() => {
    if (!data || !first.current || !wrap.current) return
    first.current = false
    reveal(wrap.current.querySelectorAll('[data-reveal]'))
  }, [data])

  // close the Delete menu on outside click or Escape
  useEffect(() => {
    if (!menu) return
    const down = (e: MouseEvent) => { if (!menuBox.current?.contains(e.target as Node)) setMenu(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false) }
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [menu])

  const filtered = user !== '' || date !== ''
  const reset = () => { setUser(''); setDate(''); setPage(1) }

  async function confirm() {
    if (!ask) return
    setBusy(true)
    try {
      const r = await api.clearAudit(ask)
      setNote(`Deleted ${r.deleted} ${r.deleted === 1 ? 'entry' : 'entries'}`)
      setAsk(null); setPage(1); load()
    } catch (e) {
      setAsk(null); setError(e instanceof Error ? e.message : 'Could not delete the audit logs.')
    } finally { setBusy(false) }
  }

  const forbidden = error.startsWith('Only administrators')

  return (
    <div className="aud" ref={wrap}>
      <section className="pbanner" data-reveal>
        <svg className="beat" viewBox="0 0 560 120" preserveAspectRatio="none" aria-hidden="true">
          <path pathLength="1" d="M0 78 H330 l12 -9 l12 9 H410 l14 8 l16 -72 l18 100 l14 -36 H520 l10 -10 l12 10 H560" />
        </svg>
        <div className="dtxt">
          <div className="eyebrow"><Link to="/dashboard" style={{ color: 'inherit', textDecoration: 'none' }}>Dashboard</Link> › Audit Logs</div>
          <h1>Audit Logs</h1>
        </div>
        <div className="bbtns">
          <Link className="btn line" to="/dashboard"><span className="aud-back"><Icon name="chev" size={16} /></span>Back to Dashboard</Link>
        </div>
      </section>

      {forbidden ? (
        <div className="empty err" role="alert" style={{ marginTop: 20 }}><b>Administrators only</b>{error}</div>
      ) : (
        <>
          <section className="aud-filters" aria-label="Filters" data-reveal>
            <span className="psel">
              <select value={user} onChange={(e) => { setUser(e.target.value); setPage(1) }} aria-label="User">
                <option value="">All users</option>
                {(data?.users ?? []).map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
              <Icon name="chev" size={16} />
            </span>
            <span className="dfield aud-date">
              <input type="date" value={date} onChange={(e) => { setDate(e.target.value); setPage(1) }} aria-label="Date" />
            </span>
            <div className="aud-tools">
              {filtered && <button className="aud-reset" onClick={reset}>Reset filters</button>}
              <div className="aud-del" ref={menuBox}>
                <button className="aud-delbtn" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu}>
                  <Icon name="trash" size={15} />Delete<Icon name="chev" size={13} />
                </button>
                {menu && (
                  <div className="aud-menu" role="menu">
                    <button role="menuitem" onClick={() => { setMenu(false); setAsk('all') }}>Delete All</button>
                    <button role="menuitem" onClick={() => { setMenu(false); setAsk('older') }}>Delete Older than 2 weeks</button>
                  </div>
                )}
              </div>
            </div>
          </section>

          {note && <p className="aud-note" role="status">{note}</p>}

          <section className="aud-card" aria-label="Audit log" data-reveal>
            {error ? (
              <div className="empty err" role="alert"><b>Couldn’t load the audit logs</b>{error} <button className="lnk" onClick={load}>Try again</button></div>
            ) : !data ? (
              <div className="skel" style={{ height: 320 }} aria-busy="true" aria-label="Loading audit logs" />
            ) : (
              <>
                <div className="aud-head" aria-hidden="true"><span>Time</span><span>User</span><span>Role</span><span>Action</span><span>Record</span></div>
                <ul className="aud-list">
                  {data.rows.map((r) => (
                    <li key={r.id}>
                      <div className="aud-t"><b>{auditTime(r.at)}</b><small>{auditDate(r.at)}</small></div>
                      <b className="aud-u">{r.user ?? '—'}</b>
                      <span className="aud-r">{r.role ?? '—'}</span>
                      <span className={`aud-a ${actionTone(r.action)}`}>{actionLabel(r.action)}</span>
                      <span className="aud-rec">{r.record ?? r.detail ?? '—'}</span>
                    </li>
                  ))}
                  {data.rows.length === 0 && <li className="empty"><b>No events found.</b>{filtered ? <>Try another user or date, or <button className="lnk" onClick={reset}>reset the filters</button>.</> : 'Activity will appear here as people use the system.'}</li>}
                </ul>
                <div className="afoot">
                  <p className="meta" aria-live="polite">Showing {data.rows.length} of {data.total} {data.total === 1 ? 'event' : 'events'}</p>
                  <Pagination page={data.page} pages={data.pages} onPage={setPage} />
                </div>
              </>
            )}
          </section>
        </>
      )}

      {ask && (
        <ConfirmDialog title={ask === 'all' ? 'Delete all audit logs?' : 'Delete older audit logs?'} confirmLabel="Yes, delete" cancelLabel="Keep them" busy={busy}
          onConfirm={confirm} onCancel={() => setAsk(null)}>
          {ask === 'all' ? 'Every entry will be permanently removed. This cannot be undone.' : 'Entries older than 2 weeks will be permanently removed. This cannot be undone.'} The clean-up itself will be recorded.
        </ConfirmDialog>
      )}
    </div>
  )
}
