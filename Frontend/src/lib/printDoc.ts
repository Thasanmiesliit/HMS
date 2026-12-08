// Shared look for everything that is printed or saved as PDF: reports, invoices/receipts and lab results.
// One letterhead, one set of colours, so the documents look like they come from the same hospital.
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

const LOGO = `<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><rect width="40" height="40" rx="11" fill="#0d9caf"/><path d="M17 9h6v8h8v6h-8v8h-6v-8H9v-6h8z" fill="#fff"/></svg>`

export const PRINT_CSS = `
@page{size:A4;margin:14mm 14mm 17mm;
  @bottom-left{content:"ABC Hospital · Hospital Management System · Confidential";font:8.5px system-ui,sans-serif;color:#7a8ca0}
  @bottom-right{content:"Page " counter(page) " of " counter(pages);font:8.5px system-ui,sans-serif;color:#7a8ca0}}
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font:12.5px/1.45 "Segoe UI",system-ui,-apple-system,Roboto,sans-serif;color:#17283b;background:#fff}
.doc{max-width:800px;margin:0 auto;padding:28px 0}
@media print{.doc{padding:0;max-width:none}}
.lh{display:flex;align-items:center;justify-content:space-between;gap:20px;padding-bottom:14px;border-bottom:3px solid #0d9caf}
.lh .brand{display:flex;align-items:center;gap:12px}
.lh .brand b{display:block;font-size:19px;letter-spacing:.2px;color:#0b2a40;line-height:1.15}
.lh .brand span{display:block;font-size:9.5px;letter-spacing:1.4px;text-transform:uppercase;color:#4d7e96;margin-top:2px}
.lh .meta{text-align:right;font-size:11px;color:#51657a;line-height:1.55}
.lh .meta b{color:#17283b}
.kicker{margin:22px 0 2px;font-size:10px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#0d8a95}
h1.title{margin:0;font-size:25px;line-height:1.2;color:#0b2a40;letter-spacing:-.2px}
.lead{margin:4px 0 0;color:#5a6e82;font-size:12px}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:18px 0 6px}
.kpi{border:1px solid #d5e2ec;border-left:4px solid #0d9caf;border-radius:8px;padding:9px 12px 10px;background:#f6fafc;break-inside:avoid}
.kpi small{display:block;font-size:9.5px;font-weight:700;letter-spacing:.7px;text-transform:uppercase;color:#5a7288}
.kpi b{display:block;margin-top:3px;font-size:17px;line-height:1.2;color:#0b2a40;white-space:nowrap}
.sec{margin-top:24px;break-inside:auto}
.sec h2{display:flex;align-items:center;gap:9px;margin:0 0 8px;font-size:13.5px;color:#0b2a40;break-after:avoid}
.sec h2 i{font-style:normal;display:inline-grid;place-items:center;width:22px;height:22px;border-radius:7px;background:#0b2a40;color:#fff;font-size:11px;font-weight:700}
table{width:100%;border-collapse:collapse;font-size:11.5px}
thead{display:table-header-group}
tr{break-inside:avoid}
th{background:#0b2a40;color:#fff;font-size:9.5px;font-weight:700;letter-spacing:.7px;text-transform:uppercase;text-align:left;padding:7px 9px}
td{padding:6.5px 9px;border-bottom:1px solid #e1eaf1;vertical-align:top;overflow-wrap:anywhere}
tbody tr:nth-child(even) td{background:#f6fafc}
th.r,td.r{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
td.first{font-weight:600;color:#0b2a40}
.empty{padding:12px;text-align:center;color:#8093a6;font-style:italic;background:#f6fafc;border:1px dashed #cfdce6;border-radius:8px}
.chart{border:1px solid #d5e2ec;border-radius:10px;padding:8px 12px;margin:0 0 10px;background:#fff;break-inside:avoid}
.note{margin:6px 2px 0;font-size:10.5px;color:#6a7e92;font-style:italic}
.chip{display:inline-block;padding:1px 8px;border-radius:10px;font-size:10px;font-weight:700;line-height:1.5;white-space:nowrap}
.chip.good{background:#dcf5e6;color:#15703a}.chip.warn{background:#fdf0cc;color:#8a6200}.chip.bad{background:#fde0e6;color:#a8102f}.chip.info{background:#dcecfa;color:#0c568a}.chip.mute{background:#e8eef3;color:#4a5f73}
.sign{display:flex;justify-content:space-between;gap:40px;margin-top:46px}
.sign div{flex:1;border-top:1px solid #9fb0c0;padding-top:5px;font-size:10px;color:#5a7288;text-align:center}
.foot{margin-top:26px;padding-top:8px;border-top:1px solid #d5e2ec;font-size:10px;color:#7a8ca0;display:flex;justify-content:space-between;gap:16px}
.cover{min-height:230mm;display:flex;flex-direction:column;justify-content:center;break-after:page}
.cover h1{font-size:34px;margin:0 0 6px;color:#0b2a40}
.toc{margin:26px 0 0;padding:0;list-style:none;border-top:1px solid #d5e2ec}
.toc li{display:flex;align-items:center;gap:12px;padding:11px 2px;border-bottom:1px solid #d5e2ec;font-size:14px;color:#0b2a40}
.toc li i{font-style:normal;display:inline-grid;place-items:center;width:26px;height:26px;border-radius:8px;background:#0d9caf;color:#fff;font-size:12px;font-weight:700}
.toc li span{margin-left:auto;font-size:11px;color:#6a7e92}
section.rep{break-before:page}
section.rep.first{break-before:auto}
`

export function letterhead(rightHtml: string): string {
  return `<div class="lh"><div class="brand">${LOGO}<div><b>ABC Hospital</b><span>Hospital Management System</span></div></div><div class="meta">${rightHtml}</div></div>`
}

export const chipFor = (text: string): string => {
  const t = text.trim().toLowerCase()
  const tone = /^(ok|paid|completed|present|approved|restocked|order received)$/.test(t) ? 'good'
    : /(low stock|pending|late|requested|scheduled|sample collected|order sent|within 90)/.test(t) ? 'warn'
    : /^(expired|absent|rejected|cancelled|urgent)$/.test(t) ? 'bad'
    : /(in progress|checked-in|confirmed|on leave|routine)/.test(t) ? 'info' : ''
  return tone ? `<span class="chip ${tone}">${esc(text)}</span>` : esc(text)
}

// money / counts / percentages are right-aligned
export const looksNumeric = (v: string) => /^(Rs\.\s?)?-?[\d,]+(\.\d+)?%?$/.test(v.trim())

// The print window has to be opened straight from the click (pop-up blockers), so it is opened first with a short
// message, and filled in once the document is ready.
export function openPrintWindow(): Window {
  const w = window.open('', '_blank')
  if (!w) throw new Error('Your browser blocked the print window. Allow pop-ups for this site and try again.')
  w.document.write('<!doctype html><title>Preparing…</title><body style="font:14px system-ui;margin:40px;color:#17283b">Preparing your document…</body>')
  return w
}

export function showAndPrint(w: Window, html: string) {
  w.document.open()
  w.document.write(html)
  w.document.close()
  w.focus()
  // let the page lay out before the print dialog opens
  window.setTimeout(() => w.print(), 250)
}

export const shell = (title: string, body: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${PRINT_CSS}</style></head><body><div class="doc">${body}</div></body></html>`
