import Modal from '../Modal'
import { Icon } from '../Icon'
import type { Invoice } from '../../api'
import { rs } from '../../lib/pharmacy'
import { KIND_LABEL, labShort, methodLabel } from '../../lib/billing'
import { slashDate } from '../../lib/format'
import { useAuth, displayName } from '../../lib/auth'
import { esc, letterhead, openPrintWindow, shell, showAndPrint } from '../../lib/printDoc'

// "Laboratory (Complete Blood Count (CBC))" style label; consultation/admission keep their plain name
const lineLabel = (i: Invoice['items'][number]) => (i.kind === 'laboratory' && i.detail ? `${KIND_LABEL[i.kind]} (${labShort(i.detail)})` : KIND_LABEL[i.kind])

type Stage = { title: string; stamp: 'PAID' | 'PART PAID' | 'UNPAID'; tone: 'good' | 'warn' | 'bad' }
function stageOf(inv: Invoice): Stage {
  if (inv.balance <= 0) return { title: 'Payment Receipt', stamp: 'PAID', tone: 'good' }
  if (inv.payments.length > 0) return { title: 'Invoice & Part-Payment Receipt', stamp: 'PART PAID', tone: 'warn' }
  return { title: 'Invoice', stamp: 'UNPAID', tone: 'bad' }
}

const INVOICE_CSS = `
.hd{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;margin-top:22px}
.hd h1{margin:0;font-size:27px;color:#0b2a40;letter-spacing:-.3px}
.stamp{display:inline-block;margin-top:8px;padding:3px 14px;border:2.5px solid;border-radius:8px;font-size:15px;font-weight:800;letter-spacing:2px;transform:rotate(-3deg)}
.stamp.good{color:#15803d;border-color:#15803d}.stamp.warn{color:#b45309;border-color:#b45309}.stamp.bad{color:#be123c;border-color:#be123c}
.ids{border:1px solid #d5e2ec;border-radius:10px;background:#f6fafc;padding:10px 14px;min-width:230px}
.ids div{display:flex;justify-content:space-between;gap:20px;padding:3px 0;font-size:11.5px}.ids span{color:#5a7288}.ids b{color:#0b2a40}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:18px}
.box{border:1px solid #d5e2ec;border-radius:10px;padding:11px 14px}
.box small{display:block;font-size:9.5px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#0d8a95;margin-bottom:5px}
.box b{display:block;font-size:15px;color:#0b2a40}.box span{display:block;color:#5a7288;font-size:11.5px;margin-top:2px}
.tot{margin:14px 0 0 auto;width:300px}
.tot div{display:flex;justify-content:space-between;padding:6px 10px;font-size:12.5px;border-bottom:1px solid #e1eaf1}
.tot .grand{background:#0b2a40;color:#fff;border-radius:8px;margin-top:8px;border:0;padding:10px 12px;font-size:14px;font-weight:700}
.tot .due{background:#fde0e6;color:#a8102f}.tot .clear{background:#dcf5e6;color:#15703a}
.wm{position:fixed;top:42%;left:0;right:0;text-align:center;font-size:120px;font-weight:900;letter-spacing:10px;color:rgba(21,128,61,.07);transform:rotate(-24deg);z-index:-1}
.thanks{margin-top:26px;padding:11px 14px;border-radius:10px;background:#f6fafc;border:1px solid #d5e2ec;font-size:11px;color:#51657a}
`

function printInvoice(inv: Invoice, printedBy: string) {
  const w = openPrintWindow()
  const st = stageOf(inv)
  const lines = inv.items.map((i, n) => `<tr><td>${n + 1}</td><td class="first">${esc(lineLabel(i))}</td><td class="r">${esc(rs(i.amount))}</td></tr>`).join('')
  const pays = inv.payments.map((p) => `<tr><td>${esc(slashDate(p.date))}</td><td>${esc(methodLabel(p.method))}</td><td class="r">${esc(rs(p.amount))}</td></tr>`).join('')
  const last = inv.payments[inv.payments.length - 1]
  const body = `<div class="wm" style="${st.stamp === 'PAID' ? '' : 'display:none'}">PAID</div>
${letterhead(`Printed ${esc(new Date().toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' }))}<br>By ${esc(printedBy)}`)}
<div class="hd"><div><p class="kicker" style="margin:0">Billing &amp; payments</p><h1>${esc(st.title)}</h1><span class="stamp ${st.tone}">${st.stamp}</span></div>
<div class="ids"><div><span>Invoice no.</span><b>#${esc(inv.code)}</b></div><div><span>Invoice date</span><b>${esc(slashDate(inv.created_on))}</b></div>
${last ? `<div><span>Last payment</span><b>${esc(slashDate(last.date))}</b></div>` : ''}</div></div>
<div class="grid2"><div class="box"><small>Billed to</small><b>${esc(inv.patient_name)}</b><span>Patient ID #${esc(inv.patient_code)}</span></div>
<div class="box"><small>Payment summary</small><b>${esc(rs(inv.paid))} paid</b><span>${inv.balance > 0 ? `${esc(rs(inv.balance))} still due` : 'No balance outstanding'}</span></div></div>
<div class="sec"><h2><i>1</i>Charges</h2><table><thead><tr><th style="width:38px">#</th><th>Description</th><th class="r">Amount</th></tr></thead><tbody>${lines}</tbody></table></div>
<div class="tot"><div><span>Total charges</span><b>${esc(rs(inv.total))}</b></div><div><span>Amount paid</span><b>${esc(rs(inv.paid))}</b></div>
<div class="grand ${inv.balance > 0 ? 'due' : 'clear'}"><span>${inv.balance > 0 ? 'Balance due' : 'Balance'}</span><span>${esc(rs(inv.balance))}</span></div></div>
${inv.payments.length ? `<div class="sec"><h2><i>2</i>Payment history</h2><table><thead><tr><th>Date</th><th>Method</th><th class="r">Amount</th></tr></thead><tbody>${pays}</tbody></table></div>` : ''}
<div class="thanks"><b>Thank you for choosing ABC Hospital.</b> Please keep this document for your records. This is a computer-generated ${st.stamp === 'UNPAID' ? 'invoice' : 'receipt'} and needs no stamp. For billing questions, please quote invoice #${esc(inv.code)}.</div>
<div class="sign"><div>Patient / guardian</div><div>Authorised by (cashier)</div></div>`
  showAndPrint(w, shell(`${st.title} ${inv.code}`, body).replace('</style>', `${INVOICE_CSS}</style>`))
}

export default function ReceiptModal({ invoice: inv, onClose }: { invoice: Invoice; onClose: () => void }) {
  const { user } = useAuth()
  const st = stageOf(inv)
  return (
    <Modal title={st.title.replace('Invoice & Part-Payment Receipt', 'Part-Payment Receipt')} subtitle={`#${inv.code} · ${inv.status === 'paid' ? 'Paid' : 'Part paid'}`} icon={<Icon name="receipt" size={22} />}
      tint="linear-gradient(135deg, #a78bfa, #7c5cf0)" onClose={onClose}>
      <div className="m-body">
        <div className="paper">
          <div className="paper-top">
            <span className="paper-logo"><Icon name="plus" size={18} /></span>
            <div><b>ABC Hospital</b><small>Hospital Management System</small></div>
            <span className={'paper-stamp ' + st.tone}>{st.stamp}</span>
          </div>
          <div className="paper-ids">
            <div><small>Billed to</small><b>{inv.patient_name}</b><span>#{inv.patient_code}</span></div>
            <div><small>Invoice</small><b>#{inv.code}</b><span>{slashDate(inv.created_on)}</span></div>
          </div>
          <table className="paper-t">
            <thead><tr><th>Description</th><th>Amount</th></tr></thead>
            <tbody>{inv.items.map((i) => <tr key={i.kind}><td>{lineLabel(i)}</td><td>{rs(i.amount)}</td></tr>)}</tbody>
          </table>
          {inv.payments.length > 0 && (
            <div className="paper-pay">
              <small>Payments received</small>
              {inv.payments.map((p) => <div key={p.id}><span>{slashDate(p.date)} · {methodLabel(p.method)}</span><b>{rs(p.amount)}</b></div>)}
            </div>
          )}
          <div className="paper-sum">
            <div><span>Total charges</span><b>{rs(inv.total)}</b></div>
            <div><span>Amount paid</span><b>{rs(inv.paid)}</b></div>
            <div className={'paper-grand ' + (inv.balance > 0 ? 'due' : 'clear')}><span>{inv.balance > 0 ? 'Balance due' : 'Paid in full'}</span><b>{rs(inv.balance)}</b></div>
          </div>
        </div>
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose}>Close</button>
          <button type="button" className="btn primary" autoFocus onClick={() => { try { printInvoice(inv, `${displayName(user)}${user ? ' (' + user.name + ')' : ''}`) } catch (e) { alert(e instanceof Error ? e.message : 'Could not open the print window.') } }}><Icon name="print" size={16} />Print / Save PDF</button>
        </div>
      </div>
    </Modal>
  )
}
