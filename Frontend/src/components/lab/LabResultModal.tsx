import Modal from '../Modal'
import { Icon } from '../Icon'
import { LabPill, LabProgress } from './LabBits'
import type { LabTest } from '../../api'
import { labWhen } from '../../lib/lab'
import { useAuth, displayName } from '../../lib/auth'
import { esc, letterhead, openPrintWindow, shell, showAndPrint } from '../../lib/printDoc'

// Opens a clean A4 page (same letterhead as reports and invoices) and prints it
function printResult(t: LabTest, printedBy: string) {
  let w: Window
  try { w = openPrintWindow() } catch (e) { return alert(e instanceof Error ? e.message : 'Could not open the print window.') }
  const rows = (t.results ?? []).map((r) => `<tr><td class="first">${esc(r.name)}</td><td class="r"><b>${esc(r.value)}</b></td><td>${esc(r.unit)}</td></tr>`).join('')
  const body = `${letterhead(`Printed ${esc(new Date().toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' }))}<br>By ${esc(printedBy)}`)}
<p class="kicker">Laboratory</p><h1 class="title">Laboratory Report</h1><p class="lead">${esc(t.test_name)}</p>
<div class="kpis"><div class="kpi"><small>Patient</small><b style="font-size:15px">${esc(t.patient_name)}</b></div><div class="kpi"><small>Patient ID</small><b style="font-size:15px">#${esc(t.patient_code)}</b></div>
<div class="kpi"><small>Priority</small><b style="font-size:15px">${t.priority === 'urgent' ? 'Urgent' : 'Routine'}</b></div><div class="kpi"><small>Reported</small><b style="font-size:15px">${esc(labWhen(t.completed_at))}</b></div></div>
<div class="sec"><h2><i>1</i>Results</h2><table><thead><tr><th>Test</th><th class="r">Result</th><th>Unit</th></tr></thead><tbody>${rows || '<tr><td colspan="3"><div class="empty">No results entered.</div></td></tr>'}</tbody></table>
<p class="note">Sample: ${esc(t.sample_type ?? '—')} · collected ${esc(labWhen(t.collected_at))} by ${esc(t.collected_by ?? '—')}</p></div>
${t.remarks ? `<div class="sec"><h2><i>2</i>Remarks</h2><div class="kpi" style="border-left-width:1px;font-size:12.5px">${esc(t.remarks)}</div></div>` : ''}
<div class="sign"><div>Laboratory technician</div><div>Reviewing doctor</div></div>
<div class="foot"><span>Laboratory report · ${esc(t.test_name)}</span><span>Computer-generated from the Hospital Management System.</span></div>`
  showAndPrint(w, shell(`Lab result – ${t.test_name}`, body))
}

export default function LabResultModal({ test, onClose }: { test: LabTest; onClose: () => void }) {
  const { user } = useAuth()
  return (
    <Modal title="Lab Result" subtitle={test.test_name} icon={<Icon name="file" size={22} />} tint="linear-gradient(135deg, #8b7bf0, #b57cf5)" onClose={onClose}>
      <div className="m-body">
        <div className="thead">
          <div><b>{test.patient_name}</b><small>#{test.patient_code}</small></div>
          <LabPill status={test.status} />
        </div>
        <LabProgress status={test.status} />
        <table className="rtable">
          <thead><tr><th scope="col">Test</th><th scope="col">Result</th><th scope="col">Unit</th></tr></thead>
          <tbody>
            {(test.results ?? []).map((r) => <tr key={r.name}><td>{r.name}</td><td><b>{r.value}</b></td><td>{r.unit}</td></tr>)}
          </tbody>
        </table>
        <p className="rmeta">Sample: {test.sample_type ?? '—'} · collected {labWhen(test.collected_at)} by {test.collected_by ?? '—'} · reported {labWhen(test.completed_at)}</p>
        {test.remarks && <div className="note-box"><b style={{ color: 'var(--tx2)', letterSpacing: '.4px', fontSize: 11 }}>REMARKS</b><span style={{ color: '#fff', fontSize: 14 }}>{test.remarks}</span></div>}
        <div className="m-foot">
          <button className="btn ghost-b" onClick={onClose}>Close</button>
          <button className="btn primary" autoFocus onClick={() => printResult(test, `${displayName(user)}${user ? ' (' + user.name + ')' : ''}`)}><Icon name="print" size={16} />Print Result</button>
        </div>
      </div>
    </Modal>
  )
}
