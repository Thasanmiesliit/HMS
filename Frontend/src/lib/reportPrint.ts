import type { Report, ReportSection } from '../api'
import { chartFor } from './printCharts'
import { chipFor, esc, letterhead, looksNumeric, openPrintWindow, shell, showAndPrint } from './printDoc'

const REPORT_LEAD: Record<string, string> = {
  patients: 'Registrations, admissions, outpatient visits and who our patients are.',
  financial: 'Money billed and collected, by category, month and payment method.',
  pharmacy: 'Stock levels, consumption, expiry alerts and the restock and disposal log.',
  appointments: 'Bookings, completions and cancellations, with today at a glance.',
  laboratory: 'Test requests, sample collection and reported results.',
  staff: 'Team, today’s attendance, leave and departments.',
}

function kpiBlock(s: ReportSection): string {
  const tiles = s.rows.map(([label, value]) => `<div class="kpi"><small>${esc(label)}</small><b>${esc(value)}</b></div>`).join('')
  const n = s.rows.length
  const cols = n <= 5 ? Math.max(n, 1) : n === 6 ? 3 : 4
  return `<div class="kpis" style="grid-template-columns:repeat(${cols},1fr)" aria-label="${esc(s.title)}">${tiles}</div>`
}

function tableBlock(s: ReportSection, n: number): string {
  // a column is numeric when every filled cell in it looks like a number
  const numeric = s.columns.map((_, c) => s.rows.length > 0 && s.rows.every((r) => { const v = String(r[c] ?? ''); return v === '' || v === '—' || looksNumeric(v) }) && c > 0)
  const head = s.columns.map((c, i) => `<th class="${numeric[i] ? 'r' : ''}">${esc(c)}</th>`).join('')
  const body = s.rows.length
    ? s.rows.map((row) => `<tr>${row.map((cell, i) => {
        const v = String(cell ?? '')
        const cls = [numeric[i] ? 'r' : '', i === 0 ? 'first' : ''].filter(Boolean).join(' ')
        const isStatus = /status|alert|event|priority/i.test(s.columns[i])
        return `<td class="${cls}">${isStatus ? chipFor(v) : esc(v)}</td>`
      }).join('')}</tr>`).join('')
    : ''
  const table = s.rows.length
    ? `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`
    : `<div class="empty">Nothing to show yet.</div>`
  return `<div class="sec"><h2><i>${n}</i>${esc(s.title)}</h2>${chartFor(s)}${table}${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}</div>`
}

function reportHtml(r: Report, printedBy: string, first: boolean): string {
  const kpis = r.sections.filter((s) => s.kind === 'kpi')
  const rest = r.sections.filter((s) => s.kind !== 'kpi')
  const ref = `RPT-${r.key.slice(0, 3).toUpperCase()}`
  const head = letterhead(`<b>${esc(ref)}</b><br>Generated ${esc(r.generated_at)}<br>By ${esc(printedBy)}`)
  return `<section class="rep${first ? ' first' : ''}">${head}
<p class="kicker">Hospital report</p><h1 class="title">${esc(r.title)}</h1><p class="lead">${esc(REPORT_LEAD[r.key] ?? '')}</p>
${kpis.map(kpiBlock).join('')}
${rest.map((s, i) => tableBlock(s, i + 1)).join('')}
<div class="foot"><span>End of ${esc(r.title)}</span><span>Figures are live data from the Hospital Management System at the time of printing.</span></div></section>`
}

export function reportsDocument(title: string, reports: Report[], generatedAt: string, printedBy: string): string {
  const single = reports.length === 1
  const cover = single ? '' : `<div class="cover">${letterhead(`Generated ${esc(generatedAt)}<br>By ${esc(printedBy)}`)}
<p class="kicker" style="margin-top:60px">Management pack</p><h1>${esc(title)}</h1>
<p class="lead">All six hospital reports in one document, each starting on its own page.</p>
<ol class="toc">${reports.map((r, i) => `<li><i>${i + 1}</i>${esc(r.title)}<span>${r.sections.length} section${r.sections.length === 1 ? '' : 's'}</span></li>`).join('')}</ol></div>`
  return shell(title, cover + reports.map((r, i) => reportHtml(r, printedBy, i === 0 && single)).join(''))
}

export async function printReports(title: string, printedBy: string, load: () => Promise<{ reports: Report[]; generated_at: string }>): Promise<void> {
  const w = openPrintWindow()
  try {
    const { reports, generated_at } = await load()
    showAndPrint(w, reportsDocument(title, reports, generated_at, printedBy))
  } catch (err) {
    w.close()
    throw err
  }
}
