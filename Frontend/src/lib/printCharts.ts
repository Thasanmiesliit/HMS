// Small inline-SVG charts for the printed reports (no chart library: they must work inside the print window).
import type { ReportSection } from '../api'
import { esc } from './printDoc'

const COLORS = ['#0d9caf', '#2f7fd8', '#f0a020', '#e5484d', '#3dae6a', '#8b6fe0', '#64748b']
const num = (v: unknown) => { const n = Number(String(v ?? '').replace(/Rs\.?/g, '').replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : 0 }
const short = (v: number) => (v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1e4 ? `${Math.round(v / 1e3)}k` : v >= 1e3 ? `${+(v / 1e3).toFixed(1)}k` : String(Math.round(v * 10) / 10))
const niceMax = (m: number) => { if (m <= 0) return 4; const p = 10 ** Math.floor(Math.log10(m)); const f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p }
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
const FONT = 'font-family="Segoe UI,system-ui,sans-serif"'

type Series = { name: string; values: number[] }

// vertical grouped bars (months, days …)
function grouped(labels: string[], series: Series[], money = false): string {
  const W = 720, H = 190, L = 44, R = 10, T = 26, B = 26
  const max = niceMax(Math.max(...series.flatMap((s) => s.values), 0))
  const pw = W - L - R, ph = H - T - B, gw = pw / labels.length
  const bw = Math.min(26, (gw * 0.74) / series.length)
  const y = (v: number) => T + ph - (v / max) * ph
  const fmt = (v: number) => (money ? short(v) : short(v))
  let g = ''
  for (let i = 0; i <= 4; i++) { const v = (max / 4) * i; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e1eaf1"/><text x="${L - 6}" y="${y(v) + 3}" text-anchor="end" font-size="9" fill="#6a7e92" ${FONT}>${fmt(v)}</text>` }
  const showVals = labels.length * series.length <= 24
  labels.forEach((lab, i) => {
    const x0 = L + gw * i + (gw - bw * series.length) / 2
    series.forEach((s, k) => {
      const v = s.values[i], h = (v / max) * ph, x = x0 + bw * k
      g += `<rect x="${x}" y="${T + ph - h}" width="${bw - 2}" height="${Math.max(h, v > 0 ? 1 : 0)}" rx="2" fill="${COLORS[k]}"/>`
      if (showVals && v > 0) g += `<text x="${x + (bw - 2) / 2}" y="${T + ph - h - 3}" text-anchor="middle" font-size="8.5" fill="#33485c" ${FONT}>${fmt(v)}</text>`
    })
    g += `<text x="${L + gw * i + gw / 2}" y="${H - 9}" text-anchor="middle" font-size="9" fill="#51657a" ${FONT}>${esc(clip(lab, 10))}</text>`
  })
  const legend = series.map((s, k) => `<g transform="translate(${W - R - 6 - (series.length - k) * 118},6)"><rect width="9" height="9" rx="2" fill="${COLORS[k]}"/><text x="14" y="8.5" font-size="9.5" fill="#33485c" ${FONT}>${esc(s.name)}</text></g>`).join('')
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img">${legend}${g}</svg>`
}

// horizontal ranked bars
function hbars(labels: string[], values: number[], money = false, color = COLORS[0]): string {
  const rows = labels.map((l, i) => ({ l, v: values[i] })).slice(0, 12)
  const W = 720, LW = 170, RW = 70, rh = 22, H = rows.length * rh + 6
  const max = Math.max(...rows.map((r) => r.v), 1)
  const bar = W - LW - RW
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img">${rows.map((r, i) => {
    const w = (r.v / max) * bar, y = i * rh + 3
    return `<text x="${LW - 8}" y="${y + 13}" text-anchor="end" font-size="10" fill="#33485c" ${FONT}>${esc(clip(r.l, 28))}</text><rect x="${LW}" y="${y + 2}" width="${bar}" height="12" rx="6" fill="#edf3f8"/><rect x="${LW}" y="${y + 2}" width="${Math.max(w, r.v > 0 ? 4 : 0)}" height="12" rx="6" fill="${color}"/><text x="${LW + Math.max(w, 4) + 6}" y="${y + 12}" font-size="10" font-weight="700" fill="#0b2a40" ${FONT}>${money ? 'Rs. ' + short(r.v) : r.v.toLocaleString('en-US')}</text>`
  }).join('')}</svg>`
}

// donut with a legend
function donut(labels: string[], values: number[], money = false): string {
  const items = labels.map((l, i) => ({ l, v: values[i] })).filter((x) => x.v > 0)
  const total = items.reduce((a, b) => a + b.v, 0)
  if (!total) return ''
  const W = 720, H = 160, cx = 90, cy = 80, r = 52, sw = 22, C = 2 * Math.PI * r
  let off = 0
  const arcs = items.map((it, i) => {
    const len = (it.v / total) * C
    const el = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${COLORS[i % COLORS.length]}" stroke-width="${sw}" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 ${cx} ${cy})"/>`
    off += len
    return el
  }).join('')
  const leg = items.slice(0, 8).map((it, i) => `<g transform="translate(220,${14 + i * 17})"><rect width="10" height="10" rx="3" fill="${COLORS[i % COLORS.length]}"/><text x="16" y="9" font-size="10.5" fill="#33485c" ${FONT}>${esc(clip(it.l, 30))}</text><text x="300" y="9" font-size="10.5" font-weight="700" fill="#0b2a40" text-anchor="end" ${FONT}>${money ? 'Rs. ' + short(it.v) : it.v.toLocaleString('en-US')}</text><text x="350" y="9" font-size="10" fill="#6a7e92" text-anchor="end" ${FONT}>${Math.round((it.v / total) * 100)}%</text></g>`).join('')
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img">${arcs}<text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="${money ? 12 : 20}" font-weight="800" fill="#0b2a40" ${FONT}>${money ? 'Rs. ' + short(total) : total.toLocaleString('en-US')}</text><text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="9" fill="#6a7e92" ${FONT}>TOTAL</text>${leg}</svg>`
}

// which chart belongs to which section (by the section title the backend sends)
export function chartFor(s: ReportSection): string {
  const rows = s.rows
  if (!rows.length) return ''
  const col = (i: number) => rows.map((r) => num(r[i]))
  const lab = rows.map((r) => String(r[0] ?? ''))
  const t = s.title
  let svg = ''
  if (t.startsWith('Monthly admissions')) svg = grouped(lab, [{ name: 'New patients', values: col(1) }, { name: 'Admissions', values: col(2) }, { name: 'Discharges', values: col(3) }])
  else if (t.startsWith('Outpatient visits')) svg = grouped(lab, [{ name: 'Booked', values: col(1) }, { name: 'Completed', values: col(2) }])
  else if (t.startsWith('Demographics · gender')) svg = donut(lab, col(1))
  else if (t.startsWith('Demographics') || t === 'Patients by department') svg = hbars(lab, col(1))
  else if (t === 'Revenue by category') svg = donut(lab, col(2), true)
  else if (t.startsWith('Revenue by month')) svg = grouped(lab, [{ name: 'Billed', values: col(1) }, { name: 'Collected', values: col(2) }], true)
  else if (t === 'Payments by method') svg = donut(lab, col(2), true)
  else if (t === 'Stock levels') svg = hbars(lab, col(2), false, '#2f7fd8')
  else if (t.startsWith('Consumption rate')) svg = hbars(lab, col(1), false, '#3dae6a')
  else if (t.startsWith('Bookings (last 14')) { const r = [...rows].reverse(); svg = grouped(r.map((x) => String(x[0]).slice(0, 5)), [{ name: 'Booked', values: r.map((x) => num(x[1])) }, { name: 'Completed', values: r.map((x) => num(x[2])) }, { name: 'Cancelled', values: r.map((x) => num(x[3])) }]) }
  else if (t === 'Status summary') svg = donut(lab, col(1))
  else if (t === 'Tests by type') svg = grouped(lab.map((l) => l.replace(/ Lab Test$/, '')), [{ name: 'Requested', values: col(1) }, { name: 'Completed', values: col(2) }])
  else if (t === 'Attendance today') {
    const si = s.columns.indexOf('Status'); const counts: Record<string, number> = {}
    rows.forEach((r) => { counts[r[si]] = (counts[r[si]] || 0) + 1 })
    svg = donut(Object.keys(counts), Object.values(counts))
  } else if (t === 'Departments') svg = grouped(lab, [{ name: 'Doctors', values: col(1) }, { name: 'Nurses & staff', values: col(2) }])
  return svg ? `<div class="chart">${svg}</div>` : ''
}
