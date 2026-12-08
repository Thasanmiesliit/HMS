import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api'
import type { ReportKey, ReportsSummary, StaffDay } from '../api'
import { Icon } from '../components/Icon'
import type { IconName } from '../components/Icon'
import { printReports } from '../lib/reportPrint'
import { useAuth, displayName } from '../lib/auth'
import { rsShort } from '../lib/pharmacy'

const num = (n: number) => n.toLocaleString('en-US')
const STAFF_COLOR: Record<StaffDay, string> = { present: '#22d37a', late: '#fbbf24', absent: '#fb7185', on_leave: '#a78bfa', not_marked: '#5b7490' }
const STAFF_TEXT: Record<StaffDay, string> = { present: 'present', late: 'late', absent: 'absent', on_leave: 'on leave', not_marked: 'not marked' }
const DONUT = ['#38bdf8', '#2dd4bf', '#fbbf24', '#a78bfa', '#7b93ad']
const PINK = '#fb7185'

// ---------- small previews, one per card ----------
function Patients({ d }: { d: ReportsSummary['patients'] }) {
  const max = Math.max(...d.months.map((m) => m.n), 1)
  const delta = d.change_pct !== null
    ? `${d.change_pct >= 0 ? '▲ +' : '▼ '}${d.change_pct}% this month`
    : d.this_month > 0 ? `▲ ${num(d.this_month)} new this month` : 'No new patients this month'
  return (
    <div className="rp-prev">
      <span className="rp-k">Total patients</span>
      <div className="rp-big"><strong>{num(d.total)}</strong><em className={d.change_pct !== null ? (d.change_pct < 0 ? 'rp-dn' : 'rp-up') : d.this_month > 0 ? 'rp-up' : 'rp-mute'}>{delta}</em></div>
      <div className="rp-bars" role="img" aria-label={`New patients per month: ${d.months.map((m) => `${m.label} ${m.n}`).join(', ')}`}>
        {d.months.map((m, i) => <span key={m.label + i} className={i === d.months.length - 1 ? 'rp-cur' : ''} style={{ height: `${Math.max((m.n / max) * 100, 8)}%` }} title={`${m.label}: ${m.n}`} />)}
      </div>
    </div>
  )
}

function Financial({ d }: { d: ReportsSummary['financial'] }) {
  const pts = d.spark.map((s) => s.cumulative)
  const lo = Math.min(...pts), hi = Math.max(...pts, lo + 1)
  const X = (i: number) => (i / Math.max(pts.length - 1, 1)) * 280
  const Y = (v: number) => 64 - ((v - lo) / (hi - lo)) * 56
  const line = pts.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ')
  const delta = d.change_pct !== null
    ? `${d.change_pct >= 0 ? '▲ +' : '▼ '}${d.change_pct}% vs yesterday`
    : d.today > 0 ? `▲ ${rsShort(d.today)} billed today` : 'No bills today'
  return (
    <div className="rp-prev">
      <span className="rp-k">Revenue summary</span>
      <div className="rp-big"><strong>{rsShort(d.billed)}</strong><em className={d.change_pct !== null ? (d.change_pct < 0 ? 'rp-dn' : 'rp-up') : d.today > 0 ? 'rp-up' : 'rp-mute'}>{delta}</em></div>
      <svg className="rp-line" viewBox="0 0 280 70" preserveAspectRatio="none" role="img" aria-label={`Total billed over the last 6 months, now ${rsShort(d.billed)}`}>
        <defs><linearGradient id="rpg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#22d37a" stopOpacity=".35" /><stop offset="1" stopColor="#22d37a" stopOpacity="0" /></linearGradient></defs>
        <path d="M0 22H280M0 46H280" stroke="#1f3a4f" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <path d={`${line} L280 70 L0 70 Z`} fill="url(#rpg)" />
        <path d={line} fill="none" stroke="#22d37a" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  )
}

function Pharmacy({ d }: { d: ReportsSummary['pharmacy'] }) {
  const total = d.slices.reduce((s, x) => s + x.stock, 0)
  const R = 40, C = 2 * Math.PI * R
  let off = 0
  const colors = d.slices.map((s, i) => (s.low ? PINK : s.name === 'Others' ? DONUT[4] : DONUT[i % 4]))
  return (
    <div className="rp-prev rp-pharm">
      <span className="rp-k blue">Medicines tracked</span>
      <div className="rp-big"><strong>{d.tracked}</strong>{d.low > 0 && <em className="rp-dn">▼ {d.low} low stock</em>}</div>
      <div className="rp-donut">
        <div className="rp-ring">
          <svg viewBox="0 0 100 100" role="img" aria-label={`${num(d.units)} units in stock across ${d.tracked} medicines`}>
            <circle cx="50" cy="50" r={R} fill="none" stroke="#14283a" strokeWidth="11" />
            {total > 0 && d.slices.map((s, i) => {
              const len = (s.stock / total) * C
              const el = <circle key={i} cx="50" cy="50" r={R} fill="none" stroke={colors[i]} strokeWidth="11" strokeDasharray={`${Math.max(len - 1, 0)} ${C}`} strokeDashoffset={-off} transform="rotate(-90 50 50)" />
              off += len
              return el
            })}
          </svg>
          <strong>{num(d.units)}</strong>
        </div>
        <ul>{d.slices.map((s, i) => <li key={i}><i style={{ background: colors[i] }} /><span>{s.name}</span><b>{num(s.stock)}</b></li>)}</ul>
      </div>
    </div>
  )
}

function Appointments({ d }: { d: ReportsSummary['appointments'] }) {
  const rows: [string, number, string][] = [['Completed', d.completed, '#6f8fb0'], ['In Progress', d.in_progress, '#2dd4bf'], ['Checked-In', d.checked_in, '#38bdf8']]
  return (
    <div className="rp-prev">
      <span className="rp-k">Today’s appointments</span>
      <div className="rp-big"><strong>{num(d.total)}</strong>{d.cancelled > 0 && <em className="rp-mute">{d.cancelled} cancelled</em>}</div>
      <ul className="rp-hbars">
        {rows.map(([label, n, color]) => (
          <li key={label}><span>{label}</span><div className="rp-track" role="img" aria-label={`${label}: ${n} of ${d.total}`}><i style={{ width: `${d.total ? Math.max((n / d.total) * 100, n ? 6 : 0) : 0}%`, background: color }} /></div><b>{n}</b></li>
        ))}
      </ul>
    </div>
  )
}

function Laboratory({ d }: { d: ReportsSummary['laboratory'] }) {
  const segs: [string, number, string][] = [['Requested', d.requested, '#38bdf8'], ['Sample collected', d.sample_collected, '#fbbf24'], ['Completed', d.completed, '#22d37a']]
  return (
    <div className="rp-prev">
      <span className="rp-k">Lab tests</span>
      <div className="rp-big"><strong>{num(d.total)}</strong></div>
      <div className="rp-seg" role="img" aria-label={segs.map(([l, n]) => `${l} ${n}`).join(', ')}>
        {segs.map(([l, n, c]) => <i key={l} style={{ flex: n || 0.0001, background: c, opacity: n ? 1 : 0.18 }} />)}
      </div>
      <div className="rp-segl">{segs.map(([l, n]) => <div key={l}><b>{n}</b><span>{l}</span></div>)}</div>
    </div>
  )
}

function Staff({ d }: { d: ReportsSummary['staff'] }) {
  const parts = (Object.keys(STAFF_TEXT) as StaffDay[]).filter((k) => d.counts[k] > 0).map((k) => `${d.counts[k]} ${STAFF_TEXT[k]}`)
  return (
    <div className="rp-prev">
      <span className="rp-k">Team members</span>
      <div className="rp-big"><strong>{num(d.total)}</strong></div>
      <div className="rp-dots">{d.dots.map((p, i) => <i key={i} style={{ background: STAFF_COLOR[p.status] }} title={`${p.name} · ${STAFF_TEXT[p.status]}`} />)}</div>
      <p className="rp-dotl">{parts.length ? parts.join(' · ') : 'Nobody on the team yet'}</p>
    </div>
  )
}

type Card = { key: ReportKey; title: string; icon: IconName; tile: string; inside: string[]; button: string }
const CARDS: Card[] = [
  { key: 'patients', title: 'Patient Statistics Report', icon: 'users', tile: 'linear-gradient(135deg, #1fb5f0, #3b6ff0)', inside: ['Monthly Admissions', 'Outpatient Visits', 'Demographics'], button: 'Download Patient Statistics Report' },
  { key: 'financial', title: 'Financial Revenue Report', icon: 'trend', tile: 'linear-gradient(135deg, #ffb020, #ff8a1f)', inside: ['Consultation', 'Laboratory', 'Pharmacy', 'Admission'], button: 'Download Financial Report' },
  { key: 'pharmacy', title: 'Pharmacy Stock Report', icon: 'pill', tile: 'linear-gradient(135deg, #19d3a5, #17a97b)', inside: ['Consumption Rate', 'Expiry Alerts', 'Restock Logs'], button: 'Download Pharmacy Report' },
  { key: 'appointments', title: 'Appointment Report', icon: 'cal', tile: 'linear-gradient(135deg, #a78bfa, #7c5cf0)', inside: ['Bookings', 'Cancellations', 'Status Summary'], button: 'Download Appointment Report' },
  { key: 'laboratory', title: 'Laboratory Report', icon: 'flask', tile: 'linear-gradient(135deg, #fb7aa8, #f0457a)', inside: ['Test Requests', 'Sample Collection', 'Results'], button: 'Download Laboratory Report' },
  { key: 'staff', title: 'Staff Report', icon: 'user', tile: 'linear-gradient(135deg, #22d3ee, #0ea5c9)', inside: ['Attendance', 'Leave Records', 'Departments'], button: 'Download Staff Report' },
]

export default function Reports() {
  const [data, setData] = useState<ReportsSummary | null>(null)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  const { user } = useAuth()
  const [busy, setBusy] = useState<ReportKey | 'all' | null>(null)
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const showToast = useCallback((text: string, bad?: boolean) => {
    setToast({ text, bad })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), 4200)
  }, [])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  useEffect(() => {
    let stale = false
    api.reportsSummary().then(
      (r) => { if (!stale) { setData(r); setError('') } },
      (e) => { if (!stale) setError(e instanceof Error ? e.message : 'Something went wrong.') },
    )
    return () => { stale = true }
  }, [tick])

  async function download(key: ReportKey | 'all', title: string) {
    if (busy) return
    setBusy(key)
    try {
      await printReports(title, `${displayName(user)}${user ? ' (' + user.name + ')' : ''}`, key === 'all' ? () => api.reportsAll() : async () => { const r = await api.report(key); return { reports: [r], generated_at: r.generated_at } })
      showToast('Report opened — choose “Save as PDF” in the print window')
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Something went wrong.', true)
    } finally {
      setBusy(null)
    }
  }

  const preview = (k: ReportKey) => {
    if (!data) return null
    switch (k) {
      case 'patients': return <Patients d={data.patients} />
      case 'financial': return <Financial d={data.financial} />
      case 'pharmacy': return <Pharmacy d={data.pharmacy} />
      case 'appointments': return <Appointments d={data.appointments} />
      case 'laboratory': return <Laboratory d={data.laboratory} />
      case 'staff': return <Staff d={data.staff} />
    }
  }

  return (
    <>
      <section className="pbanner">
        <svg className="beat" viewBox="0 0 560 120" preserveAspectRatio="none" aria-hidden="true">
          <path pathLength="1" d="M0 78 H330 l12 -9 l12 9 H410 l14 8 l16 -72 l18 100 l14 -36 H520 l10 -10 l12 10 H560" />
        </svg>
        <div className="dtxt">
          <div className="eyebrow">Insights · System reports</div>
          <h1>Reports &amp; Analytics</h1>
          <div className="dchips">
            <span className="dchip"><i style={{ background: '#38bdf8' }} />6 reports</span>
            <span className="dchip"><i style={{ background: '#2ee59d' }} />Patients</span>
            <span className="dchip"><i style={{ background: '#ffd02f' }} />Revenue</span>
            <span className="dchip"><i style={{ background: '#fb923c' }} />Pharmacy</span>
          </div>
        </div>
        <button className="btn primary pbtn" disabled={!!busy} onClick={() => download('all', 'Hospital Reports')}>
          <Icon name="download" />{busy === 'all' ? 'Preparing…' : 'Export Reports PDF'}
        </button>
      </section>

      {error && !data && (
        <div className="empty err" role="alert" style={{ marginTop: 20 }}><b>Couldn’t load the reports</b>{error} <button className="lnk" onClick={() => setTick((t) => t + 1)}>Try again</button></div>
      )}
      {!data && !error && <p className="meta" style={{ marginTop: 24 }} role="status">Loading reports…</p>}

      {data && (
        <div className="rp-grid">
          {CARDS.map((c) => (
            <article key={c.key} className="rp-card" aria-label={c.title}>
              <header><span className="rp-ico" style={{ background: c.tile }}><Icon name={c.icon} size={24} /></span><h2>{c.title}</h2></header>
              {preview(c.key)}
              <p className="rp-in">What’s inside</p>
              <ul className="rp-chips">{c.inside.map((t) => <li key={t}>{t}</li>)}</ul>
              <button className="btn rp-dl" disabled={!!busy} onClick={() => download(c.key, c.title)}>
                <Icon name="download" size={16} />{busy === c.key ? 'Preparing…' : c.button}
              </button>
            </article>
          ))}
        </div>
      )}

      {toast && <div className={`toast ${toast.bad ? 'bad' : ''}`} role="status">{!toast.bad && <Icon name="check" />}{toast.text}</div>}
    </>
  )
}
