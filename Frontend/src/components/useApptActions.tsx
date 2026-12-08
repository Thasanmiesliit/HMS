import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { api } from '../api'
import type { Appointment } from '../api'
import AppointmentModal from './AppointmentModal'
import type { PickedPatient } from './PatientPicker'
import ConfirmDialog from './ConfirmDialog'
import HistoryModal from './HistoryModal'
import { Icon } from './Icon'
import { PRIMARY, dmyDate, notifyApptChanged, time12 } from '../lib/appointments'

type Dlg =
  | { kind: 'form'; appt: Appointment | null; patient?: PickedPatient | null; doctorId?: number }
  | { kind: 'cancel'; appt: Appointment }
  | { kind: 'history'; appt: Appointment }

// Everything the two Appointments pages share: the booking/edit window, cancel confirmation,
// history window, quick status buttons and the little "done" message.
export function useApptActions(reload: () => void, dateForNew: string) {
  const [dlg, setDlg] = useState<Dlg | null>(null)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const say = useCallback((text: string, bad = false) => {
    setToast({ text, bad })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), 3600)
  }, [])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const changed = useCallback(() => { reload(); notifyApptChanged() }, [reload])

  const book = (patient?: PickedPatient | null, doctorId?: number) => setDlg({ kind: 'form', appt: null, patient, doctorId })
  const edit = (appt: Appointment) => setDlg({ kind: 'form', appt })
  const askCancel = (appt: Appointment) => setDlg({ kind: 'cancel', appt })
  const history = (appt: Appointment) => setDlg({ kind: 'history', appt })
  const openById = async (id: number) => {
    try { edit(await api.getAppointment(id)) } catch (e) { say(e instanceof Error ? e.message : 'Could not open that appointment.', true) }
  }

  const historyById = async (id: number) => {
    try { history(await api.getAppointment(id)) } catch (e) { say(e instanceof Error ? e.message : 'Could not open the history.', true) }
  }

  // Confirm / Check in / Start visit / Complete
  async function advance(a: Appointment) {
    const step = PRIMARY[a.status]
    if (!step) return edit(a)
    try {
      await api.setApptStatus(a.id, step.to)
      say(`${a.patient_name}: ${step.label.toLowerCase()} done`)
    } catch (e) {
      say(e instanceof Error ? e.message : 'Could not change the status.', true)
    }
    changed() // refresh either way, so a stale screen catches up
  }

  async function confirmCancel() {
    if (dlg?.kind !== 'cancel') return
    setBusy(true)
    try {
      await api.setApptStatus(dlg.appt.id, 'cancelled')
      say(`Appointment for ${dlg.appt.patient_name} cancelled`)
    } catch (e) {
      say(e instanceof Error ? e.message : 'Could not cancel.', true)
    }
    setBusy(false)
    setDlg(null)
    changed()
  }

  const ui: ReactNode = (
    <>
      {dlg?.kind === 'form' && (
        <AppointmentModal appt={dlg.appt} initialDate={dateForNew} initialPatient={dlg.patient} initialDoctorId={dlg.doctorId} onClose={() => setDlg(null)}
          onDone={(a, what) => {
            setDlg(null)
            say(what === 'booked' ? `Booked ${a.patient_name} with ${a.doctor_name} on ${dmyDate(a.date)} at ${time12(a.time)}`
              : what === 'cancelled' ? `Appointment for ${a.patient_name} cancelled` : `Saved changes for ${a.patient_name}`)
            changed()
          }} />
      )}
      {dlg?.kind === 'cancel' && (
        <ConfirmDialog title="Cancel this appointment?" confirmLabel="Yes, cancel it" cancelLabel="Keep it" busy={busy} busyLabel="Cancelling…"
          onConfirm={confirmCancel} onCancel={() => setDlg(null)}>
          {dlg.appt.patient_name} with {dlg.appt.doctor_name} on {dmyDate(dlg.appt.date)} at {time12(dlg.appt.time)}. The time slot becomes free again.
        </ConfirmDialog>
      )}
      {dlg?.kind === 'history' && (
        <HistoryModal patient={{ id: dlg.appt.patient_id, name: dlg.appt.patient_name, patient_code: dlg.appt.patient_code }} onClose={() => setDlg(null)} />
      )}
      {toast && <div className={`toast ${toast.bad ? 'bad' : ''}`} role="status">{!toast.bad && <Icon name="check" />}{toast.text}</div>}
    </>
  )

  return { ui, book, edit, askCancel, history, openById, historyById, advance, say }
}
