import { Icon } from './Icon'
import { STATUS_LABEL } from '../lib/appointments'
import type { ApptStatus } from '../api'

// Status is shown with a dot (or a tick) AND a word, never colour alone
export default function StatusPill({ status }: { status: ApptStatus }) {
  return (
    <span className={`sp ${status}`}>
      {status === 'completed' ? <Icon name="check" size={13} /> : <i />}
      {STATUS_LABEL[status]}
    </span>
  )
}
