import type { LabStatus, LabTest } from '../../api'
import { LAB_LABEL, LAB_ORDER } from '../../lib/lab'

export function LabPill({ status }: { status: LabStatus }) {
  return <span className={`lpill ${status}`}><i />{LAB_LABEL[status]}</span>
}

// The card at the top of the collect / result windows: test name, patient and current status
export function TestHead({ test }: { test: LabTest }) {
  return (
    <div className="thead">
      <div><b>{test.test_name}</b><small>{test.patient_name}{test.priority === 'urgent' ? ' · Urgent' : ''}</small></div>
      <LabPill status={test.status} />
    </div>
  )
}

// Three bars: Requested -> Sample collected -> Completed
export function LabProgress({ status, labelled = true }: { status: LabStatus; labelled?: boolean }) {
  const at = LAB_ORDER.indexOf(status)
  return (
    <ol className="lbars" aria-label={`Progress: ${LAB_LABEL[status]}`}>
      {LAB_ORDER.map((s, i) => (
        <li key={s} className={i <= at ? `on ${status}` : ''}>
          <span className="bar" />
          {labelled && <small>{s === 'sample_collected' ? 'Sample collected' : LAB_LABEL[s]}</small>}
        </li>
      ))}
    </ol>
  )
}
