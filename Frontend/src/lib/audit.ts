// Plain-English names and colours for the action codes the backend writes to audit_log
export type Tone = 'red' | 'cyan' | 'violet' | 'green' | 'amber' | 'plain'

export const ACTIONS: Record<string, [string, Tone]> = {
  login: ['Logged in', 'plain'], logout: ['Logged out', 'plain'],
  login_failed: ['Failed login', 'red'], login_blocked: ['Login blocked', 'red'],
  viewed_patient_record: ['Viewed patient record', 'green'], registered_patient: ['Registered patient', 'green'],
  updated_patient: ['Updated patient', 'green'], admitted_patient: ['Admitted patient', 'green'],
  discharged_patient: ['Discharged patient', 'green'], uploaded_document: ['Uploaded document', 'green'],
  booked_appointment: ['Booked appointment', 'violet'], rescheduled_appointment: ['Rescheduled appointment', 'violet'],
  updated_appointment: ['Updated appointment', 'violet'],
  added_team_member: ['Added team member', 'green'], updated_team_member: ['Updated team member', 'green'],
  removed_team_member: ['Removed team member', 'red'], reset_password: ['Reset password', 'amber'],
  marked_attendance: ['Marked attendance', 'amber'], requested_leave: ['Requested leave', 'amber'], reviewed_leave: ['Reviewed leave', 'amber'],
  saved_emr: ['Saved EMR and prescription', 'green'],
  ordered_lab_test: ['Ordered lab test', 'cyan'], collected_sample: ['Collected sample', 'amber'], entered_lab_result: ['Entered lab result', 'cyan'],
  added_medicine: ['Added medicine', 'green'], restocked_medicine: ['Restocked medicine', 'green'], ordered_stock: ['Ordered stock', 'amber'],
  disposed_stock: ['Disposed stock', 'red'], dispensed_medicine: ['Dispensed medicine', 'green'],
  created_invoice: ['Created invoice', 'green'], recorded_payment: ['Recorded payment', 'green'],
  cleared_audit: ['Deleted audit logs', 'red'],
}

export const actionLabel = (code: string) => ACTIONS[code]?.[0] ?? code.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
export const actionTone = (code: string): Tone => ACTIONS[code]?.[1] ?? 'plain'

// "2026-10-13T11:05:00"  ->  "11:05 AM" and "13/10/2026"
export function auditTime(at: string) {
  const h = Number(at.slice(11, 13)), m = at.slice(14, 16)
  return `${String(h % 12 || 12).padStart(2, '0')}:${m} ${h < 12 ? 'AM' : 'PM'}`
}
export const auditDate = (at: string) => `${at.slice(8, 10)}/${at.slice(5, 7)}/${at.slice(0, 4)}`
