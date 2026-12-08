// Shared bits for the Appointments pages
import type { ApptStatus } from '../api'

export const STATUS_LABEL: Record<ApptStatus, string> = {
  scheduled: 'Scheduled',
  confirmed: 'Confirmed',
  checked_in: 'Checked-In',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
}
export const STATUS_ORDER: ApptStatus[] = ['scheduled', 'confirmed', 'checked_in', 'in_progress', 'completed', 'cancelled']

// Same rules as the server: which status may come next
export const NEXT: Record<ApptStatus, ApptStatus[]> = {
  scheduled: ['confirmed', 'cancelled'],
  confirmed: ['checked_in', 'cancelled'],
  checked_in: ['in_progress', 'cancelled'],
  in_progress: ['completed'],
  completed: [],
  cancelled: [],
}
export const isFinal = (s: ApptStatus) => NEXT[s].length === 0

// The main button on a row
export const PRIMARY: Partial<Record<ApptStatus, { label: string; to: ApptStatus }>> = {
  scheduled: { label: 'Confirm', to: 'confirmed' },
  confirmed: { label: 'Check in', to: 'checked_in' },
  checked_in: { label: 'Start visit', to: 'in_progress' },
  in_progress: { label: 'Complete', to: 'completed' },
}

// Visits are 45 minutes; start times are every 15 minutes from 09:00 to 15:00
export const DURATION = 45
export const SLOTS: string[] = (() => {
  const out: string[] = []
  for (let m = 9 * 60; m <= 15 * 60; m += 15) out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
  return out
})()

export const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

// "09:30" -> "09:30 AM"
export function time12(t: string) {
  const [h, m] = t.split(':').map(Number)
  return `${String(h % 12 || 12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const monthName = (m: number) => MONTH_LONG[m - 1]

const parts = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return { y, m, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() }
}
// "2026-10-13" -> "Tuesday, 13 October 2026"
export function longDate(iso: string) {
  const { y, m, d, wd } = parts(iso)
  return `${WEEKDAY_LONG[wd]}, ${d} ${MONTH_LONG[m - 1]} ${y}`
}
// "2026-10-13" -> "TUESDAY · 13 OCTOBER"
export function bannerDate(iso: string) {
  const { m, d, wd } = parts(iso)
  return `${WEEKDAY_LONG[wd]} · ${d} ${MONTH_LONG[m - 1]}`.toUpperCase()
}
// "2026-10-13" -> "Oct 13, 2026"
export function usDate(iso: string) {
  const { y, m, d } = parts(iso)
  return `${MONTH_LONG[m - 1].slice(0, 3)} ${d}, ${y}`
}
// "2026-10-13" -> "13 Oct 2026"
export function dmyDate(iso: string) {
  const { y, m, d } = parts(iso)
  return `${d} ${MONTH_LONG[m - 1].slice(0, 3)} ${y}`
}
export const shortDay = (iso: string) => {
  const { m, d, wd } = parts(iso)
  return `${WEEKDAY_LONG[wd].slice(0, 3)} ${d} ${MONTH_LONG[m - 1].slice(0, 3)}`
}

// Tell other parts of the page (the sidebar badge) that appointments changed
export const APPT_EVENT = 'hms:appointments-changed'
export const notifyApptChanged = () => window.dispatchEvent(new Event(APPT_EVENT))
