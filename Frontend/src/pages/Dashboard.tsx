import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { useAuth, displayName } from '../lib/auth'
import type { Dashboard as Data } from '../api'
import { Icon } from '../components/Icon'
import type { IconName } from '../components/Icon'
import StatusPill from '../components/StatusPill'
import { initials, todayISO } from '../lib/format'
import { bannerDate, time12 } from '../lib/appointments'
import { rsShort } from '../lib/pharmacy'
import { smoothPath } from '../lib/chart'
import { countTo, drawPath, fadeIn, growBars, reveal } from '../lib/motion'

const num = (n: number) => n.toLocaleString('en-US')
const plural = (n: number, one: string, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`
const BLUE = '#3b9bff', ORANGE = '#e98f5b'

// ---------- a number that counts up when it appears ----------
function CountUp({ value, format = num, className }: { value: number; format?: (n: number) => string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const done = useRef<number | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const a = countTo(el, done.current ?? 0, value, format, () => { done.current = value })
    return () => { a?.cancel() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return <span ref={ref} className={className}>{format(value)}</span>
}

// ---------- tiny line under each metric ----------
function Spark({ data, label }: { data: number[]; label: string }) {
  const ref = useRef<SVGPathElement>(null)
  const lo = Math.min(...data), hi = Math.max(...data)
  const pts: [number, number][] = data.map((v, i) => [(i / Math.max(data.length - 1, 1)) * 160, hi === lo ? 22 : 30 - ((v - lo) / (hi - lo)) * 26])
  const d = smoothPath(pts)
  useEffect(() => { const a = drawPath(ref.current, 250); return () => { a?.cancel() } }, [d])
  return (
    <svg className="dsh-spark" viewBox="0 0 160 35" preserveAspectRatio="none" role="img" aria-label={label}>
      <path ref={ref} d={d} pathLength={1} fill="none" stroke={BLUE} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

type Tone = 'up' | 'down' | 'cyan' | 'mute'
function Metric({ label, icon, tint, value, format, tone, detail, detailIcon, spark, sparkLabel }: {
  label: string; icon: IconName; tint: string; value: number; format?: (n: number) => string
  tone: Tone; detail: string; detailIcon: IconName; spark: number[]; sparkLabel: string
}) {
  return (
    <article className="dsh-card dsh-metric" data-reveal>
      <header><span>{label}</span><i className={`dsh-ico ${tint}`}><Icon name={icon} size={20} /></i></header>
      <strong><CountUp value={value} format={format} /></strong>
      <p className={`dsh-detail ${tone}`}><Icon name={detailIcon} size={15} />{detail}</p>
      <Spark data={spark} label={sparkLabel} />
    </article>
  )
}

// ---------- patient flow chart ----------
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(600)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setW(el.clientWidth || 600)
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function FlowChart({ days }: { days: Data['flow']['days'] }) {
  const [box, W] = useWidth()
  const [hover, setHover] = useState<number | null>(null)
  const aRef = useRef<SVGPathElement>(null), dRef = useRef<SVGPathElement>(null), areaRef = useRef<SVGPathElement>(null)
  const H = 280, padL = 44, padR = 36, top = 8, bottom = 246
  const max = Math.max(...days.map((d) => Math.max(d.admissions, d.discharges)), 1)
  const yMax = Math.max(20, Math.ceil(max / 20) * 20)
  const X = (i: number) => padL + 8 + (i / Math.max(days.length - 1, 1)) * (W - padL - padR - 8)
  const Y = (v: number) => bottom - (v / yMax) * (bottom - top)
  const aPts = days.map((d, i): [number, number] => [X(i), Y(d.admissions)])
  const dPts = days.map((d, i): [number, number] => [X(i), Y(d.discharges)])
  const aPath = smoothPath(aPts), dPath = smoothPath(dPts)
  const area = `${aPath} L${X(days.length - 1)} ${bottom} L${X(0)} ${bottom} Z`
  const ticks = [0, 1, 2, 3, 4].map((k) => (yMax / 4) * k)
  const last = days[days.length - 1]
  // keep the two end labels apart when the lines finish close together
  let la = Y(last.admissions), ld = Y(last.discharges)
  if (Math.abs(la - ld) < 15) { if (la <= ld) { la -= 8; ld += 8 } else { la += 8; ld -= 8 } }
  const key = days.map((d) => `${d.admissions}/${d.discharges}`).join()

  useEffect(() => {
    const anims = [drawPath(aRef.current, 150, 1400), drawPath(dRef.current, 300, 1400), fadeIn(areaRef.current, 500)]
    return () => anims.forEach((a) => a?.cancel())
  }, [key])

  const summary = days.map((d) => `${d.label}: ${d.admissions} admitted, ${d.discharges} discharged`).join('; ')
  const move = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - r.left
    let best = 0
    days.forEach((_, i) => { if (Math.abs(X(i) - x) < Math.abs(X(best) - x)) best = i })
    setHover(best)
  }
  const h = hover !== null ? days[hover] : null

  return (
    <div className="dsh-chart" ref={box}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Admissions and discharges for the last 7 days. ${summary}`}
        onMouseMove={move} onMouseLeave={() => setHover(null)}>
        <defs><linearGradient id="dshArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={BLUE} stopOpacity=".28" /><stop offset="1" stopColor={BLUE} stopOpacity="0" /></linearGradient></defs>
        {ticks.map((t) => (
          <g key={t}>
            <text x="0" y={Y(t) + 4} className="dsh-ax">{Math.round(t)}</text>
            <line x1={padL} x2={W} y1={Y(t)} y2={Y(t)} className="dsh-grid" />
          </g>
        ))}
        <path ref={areaRef} d={area} fill="url(#dshArea)" />
        <path ref={dRef} d={dPath} pathLength={1} fill="none" stroke={ORANGE} strokeWidth="2.4" strokeLinecap="round" />
        <path ref={aRef} d={aPath} pathLength={1} fill="none" stroke={BLUE} strokeWidth="2.6" strokeLinecap="round" />
        {days.map((d, i) => <text key={d.day} x={X(i)} y="268" textAnchor="middle" className="dsh-ax">{d.label}</text>)}
        <circle cx={X(days.length - 1)} cy={Y(last.admissions)} r="4" fill="#0a111b" stroke={BLUE} strokeWidth="2" />
        <circle cx={X(days.length - 1)} cy={Y(last.discharges)} r="4" fill="#0a111b" stroke={ORANGE} strokeWidth="2" />
        <text x={W - 2} y={la + 4} textAnchor="end" className="dsh-end">{last.admissions}</text>
        <text x={W - 2} y={ld + 4} textAnchor="end" className="dsh-end">{last.discharges}</text>
        {hover !== null && (
          <g>
            <line x1={X(hover)} x2={X(hover)} y1={top} y2={bottom} className="dsh-guide" />
            <circle cx={X(hover)} cy={Y(days[hover].admissions)} r="4.5" fill={BLUE} />
            <circle cx={X(hover)} cy={Y(days[hover].discharges)} r="4.5" fill={ORANGE} />
          </g>
        )}
      </svg>
      {h && hover !== null && (
        <div className="dsh-tip" style={{ left: Math.min(Math.max(X(hover), 70), W - 70) }} role="status">
          <b>{h.label}</b><span><i style={{ background: BLUE }} />{h.admissions} admitted</span><span><i style={{ background: ORANGE }} />{h.discharges} discharged</span>
        </div>
      )}
    </div>
  )
}

// ---------- page ----------
export default function Dashboard() {
  const { user } = useAuth()
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  const page = useRef<HTMLDivElement>(null)
  const first = useRef(true)

  const load = useCallback(() => {
    api.dashboard().then((d) => { setData(d); setError('') }, (e) => setError(e instanceof Error ? e.message : 'Could not load the dashboard.'))
  }, [])
  useEffect(() => {
    load()
    const t = window.setInterval(load, 30000) // "Real-time metrics": refresh every 30 seconds
    window.addEventListener('focus', load)
    return () => { window.clearInterval(t); window.removeEventListener('focus', load) }
  }, [load, tick])

  // first time the numbers arrive: cards slide in, bars grow
  useEffect(() => {
    if (!data || !first.current || !page.current) return
    first.current = false
    const root = page.current
    // one-shot animations: no cleanup, or React's double-run in development would cancel them half way
    reveal(root.querySelectorAll('[data-reveal]'))
    growBars(root.querySelectorAll<HTMLElement>('[data-grow]'), 500)
  }, [data])

  if (!data) {
    return (
      <div className="dsh">
        {error
          ? <div className="empty err" role="alert"><b>Couldn’t load the dashboard</b>{error} <button className="lnk" onClick={() => { setError(''); setTick((t) => t + 1) }}>Try again</button></div>
          : <p className="meta" role="status">Loading dashboard…</p>}
      </div>
    )
  }

  const { metrics: m, today, flow, beds, appointments, alerts } = data
  const hour = new Date().getHours()
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const summary = today.total === 0
    ? <><span className="cy">No appointments today.</span></>
    : <><span className="cy">{plural(today.total, 'appointment')} today{today.pending > 0 ? ',' : '.'}</span>{today.pending > 0 ? ` ${today.pending} to go.` : ' All done.'}</>
  const hot = beds.wards.filter((w) => w.pct > 85).map((w) => w.ward)
  const progress = today.total ? Math.round((today.completed / today.total) * 100) : 0

  const pPatients = m.patients.change_pct
  const pRev = m.revenue.change_pct

  return (
    <div className="dsh" ref={page}>
      <section className="pbanner dsh-hero" data-reveal>
        <svg className="beat" viewBox="0 0 560 120" preserveAspectRatio="none" aria-hidden="true">
          <path pathLength="1" d="M0 78 H330 l12 -9 l12 9 H410 l14 8 l16 -72 l18 100 l14 -36 H520 l10 -10 l12 10 H560" />
        </svg>
        <div className="dtxt">
          <div className="eyebrow">{bannerDate(todayISO())} · Schedule</div>
          <h1>{hello}, {displayName(user)}.<br />{summary}</h1>
          <div className="dchips">
            <span className="dchip"><i style={{ background: m.lab.urgent > 0 ? '#fb7185' : '#2ee59d' }} />{m.lab.urgent > 0 ? `${plural(m.lab.urgent, 'urgent lab request')}` : 'No urgent lab requests'}</span>
            <span className="dchip"><i style={{ background: m.pharmacy.low > 0 ? '#ffd02f' : '#2ee59d' }} />{m.pharmacy.low > 0 ? `${plural(m.pharmacy.low, 'pharmacy low-stock alert')}` : 'No low-stock alerts'}</span>
            <span className="dchip"><i style={{ background: '#19d3c5' }} />Real-time metrics</span>
          </div>
        </div>
        <div className="dsh-acts">
          <Link className="btn primary dsh-b1" to="/appointments?new=1"><Icon name="plus" size={16} />New Appointment</Link>
          <Link className="btn dsh-b2" to="/patients?new=1"><Icon name="userplus" size={20} />Register Patient</Link>
        </div>
      </section>

      <section className="dsh-metrics" aria-label="Key metrics">
        <Metric label="Total patients" icon="users" tint="t0" value={m.patients.total} tone={pPatients !== null && pPatients < 0 ? 'down' : m.patients.this_month > 0 || (pPatients ?? 0) > 0 ? 'up' : 'mute'}
          detail={pPatients !== null ? `${pPatients >= 0 ? '+' : ''}${pPatients}% this month` : m.patients.this_month > 0 ? `${num(m.patients.this_month)} new this month` : 'None new this month'}
          detailIcon={pPatients !== null && pPatients < 0 ? 'warn' : 'trend'} spark={m.patients.spark} sparkLabel={`Total patients, last 7 days: ${m.patients.spark.join(', ')}`} />
        <Metric label="Today’s appts" icon="cal" tint="t1" value={m.appointments.total} tone={m.appointments.total ? 'cyan' : 'mute'}
          detail={m.appointments.total ? `${num(m.appointments.pending)} pending` : 'None today'} detailIcon="clock"
          spark={m.appointments.spark} sparkLabel={`Appointments per day, last 7 days: ${m.appointments.spark.join(', ')}`} />
        <Metric label="Revenue summary" icon="wallet" tint="t2" value={m.revenue.billed} format={rsShort} tone={pRev !== null && pRev < 0 ? 'down' : m.revenue.today > 0 ? 'up' : 'mute'}
          detail={pRev !== null ? `${pRev >= 0 ? '+' : ''}${pRev}% vs yesterday` : m.revenue.today > 0 ? `${rsShort(m.revenue.today)} billed today` : 'No bills today'}
          detailIcon={pRev !== null && pRev < 0 ? 'warn' : 'trend'} spark={m.revenue.spark} sparkLabel={`Billed per day, last 7 days: ${m.revenue.spark.join(', ')}`} />
        <Metric label="Lab requests" icon="flask" tint="t3" value={m.lab.open} tone={m.lab.urgent > 0 ? 'down' : 'mute'}
          detail={m.lab.urgent > 0 ? `${num(m.lab.urgent)} urgent` : 'None urgent'} detailIcon={m.lab.urgent > 0 ? 'warn' : 'check'}
          spark={m.lab.spark} sparkLabel={`Lab requests per day, last 7 days: ${m.lab.spark.join(', ')}`} />
        <Metric label="Pharmacy alerts" icon="pill" tint="t3" value={m.pharmacy.low} tone={m.pharmacy.low > 0 ? 'down' : 'up'}
          detail={m.pharmacy.low > 0 ? 'Low stock' : 'All stocked'} detailIcon={m.pharmacy.low > 0 ? 'warn' : 'check'}
          spark={m.pharmacy.spark} sparkLabel={`Medicine units dispensed per day, last 7 days: ${m.pharmacy.spark.join(', ')}`} />
      </section>

      <section className="dsh-two">
        <article className="dsh-card dsh-flow" data-reveal>
          <header>
            <div><h2>Patient flow · last 7 days</h2><p>Daily admissions versus discharges</p></div>
            <div className="dsh-legend"><span><i style={{ background: BLUE }} />Admissions</span><span><i style={{ background: ORANGE }} />Discharges</span></div>
          </header>
          <FlowChart days={flow.days} />
          <dl className="dsh-stats">
            <div><dt>Avg. admissions / day</dt><dd><CountUp value={flow.avg_admissions} /></dd></div>
            <div><dt>Avg. discharges / day</dt><dd><CountUp value={flow.avg_discharges} /></dd></div>
            <div><dt>Peak day</dt><dd>{flow.peak ? `${flow.peak.label} · ${flow.peak.admissions}` : '—'}</dd></div>
            <div><dt>Net census</dt><dd className={flow.net > 0 ? 'up' : flow.net < 0 ? 'dn' : ''}>{flow.net > 0 ? '+' : ''}{flow.net}</dd></div>
          </dl>
        </article>

        <article className="dsh-card dsh-beds" data-reveal>
          <h2>Bed occupancy</h2><p>By ward · live</p>
          <div className="dsh-total"><strong><CountUp value={beds.pct} format={(n) => `${n}%`} /></strong><span>{num(beds.used)} of {num(beds.total)} beds in use · {num(Math.max(beds.total - beds.used, 0))} free</span></div>
          <ul>
            {beds.wards.map((w) => (
              <li key={w.ward} title={`${w.used} of ${w.beds} beds`}>
                <span>{w.ward}</span>
                <div className="dsh-track" role="img" aria-label={`${w.ward}: ${w.used} of ${w.beds} beds, ${w.pct}%`}><i data-grow style={{ width: `${Math.min(w.pct, 100)}%` }} className={w.pct > 85 ? 'hot' : ''} /></div>
                <b>{w.pct}%</b>
              </li>
            ))}
          </ul>
          {hot.length > 0
            ? <p className="dsh-note bad" role="status"><Icon name="warn" size={18} />{hot.join(' and ')} {hot.length === 1 ? 'is' : 'are'} above 85% capacity</p>
            : <p className="dsh-note ok" role="status"><Icon name="check" size={18} />All wards are below 85% capacity</p>}
        </article>
      </section>

      <section className="dsh-two">
        <article className="dsh-card dsh-appts" data-reveal>
          <header>
            <div><h2>Recent &amp; Today’s Appointments</h2><p>Next up in your queue</p></div>
            <Link className="dsh-all" to="/appointments/all">View All <span aria-hidden="true">→</span></Link>
          </header>
          {appointments.length === 0 ? (
            <div className="empty"><b>No appointments today</b><Link className="lnk" to="/appointments?new=1">Schedule one</Link></div>
          ) : (
            <div className="dsh-scroll">
              <table>
                <thead><tr><th>Patient</th><th>Doctor</th><th>Time</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {appointments.map((a) => (
                    <tr key={a.id}>
                      <td><span className="dsh-pt"><span className={`ava g${a.patient_id % 3}`}>{initials(a.patient)}</span><b>{a.patient}</b></span></td>
                      <td><span className="dsh-dr">{a.doctor}<small>{a.department}</small></span></td>
                      <td className="dsh-time">{time12(a.time)}</td>
                      <td><StatusPill status={a.status} /></td>
                      <td><Link className="dsh-emr" to={`/emr?patient=${a.patient_id}`} aria-label={`View EMR of ${a.patient}`}>View EMR</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="dsh-prog">
            <div><span>Today’s progress</span><span>{num(today.completed)} of {num(today.total)} completed · {num(today.pending)} pending</span></div>
            <div className="dsh-track big" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="Today’s completed appointments"><i data-grow style={{ width: `${progress}%` }} /></div>
          </div>
        </article>

        <article className="dsh-card dsh-alerts" data-reveal>
          <h2>System &amp; Pharmacy Alerts</h2>
          {alerts.length === 0 ? (
            <p className="dsh-clear" role="status"><Icon name="check" size={20} />All clear. Nothing needs attention right now.</p>
          ) : alerts.map((a, i) => (
            <Link key={i} to={a.to} className={`dsh-alert ${a.level}`}>
              <i><Icon name={a.kind === 'stock' ? 'warn' : 'flask'} size={22} /></i>
              <span><b>{a.title}</b>{a.text}</span>
            </Link>
          ))}
          {user?.role === 'admin' && <Link className="dsh-audit" to="/audit">View Audit Logs</Link>}
        </article>
      </section>
    </div>
  )
}

