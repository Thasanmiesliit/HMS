// Small helpers for showing patient data

export const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-']

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'

export const sexLabel = (g: string | null) => (g === 'M' ? 'Male' : g === 'F' ? 'Female' : '—')

// "O+" -> "o", "AB-" -> "ab"  (used for badge colours)
export const bloodClass = (b: string | null) => (b ? b.replace(/[+-]/g, '').toLowerCase().replace('ab', 'abg') : 'none')

export const dash = (v: string | number | null | undefined) => (v === null || v === undefined || v === '' ? '—' : String(v))

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

// "2026-10-13" -> { d: "13", m: "OCT" }
export function dayParts(iso: string) {
  const [, m, d] = iso.split('-')
  return { d: String(Number(d)), m: MONTHS[Number(m) - 1] ?? '' }
}
export const shortDate = (iso: string) => {
  const { d, m } = dayParts(iso)
  return `${d} ${m}`
}
// "2026-10-13" -> "13/10/2026"
export const slashDate = (iso: string) => iso.split('-').reverse().join('/')

// Today as YYYY-MM-DD in the computer's own time zone
export function todayISO() {
  const n = new Date()
  const p = (x: number) => String(x).padStart(2, '0')
  return `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`
}

const dayNumber = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000)
}
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from)

// "09:30" -> "9:30 AM"
export function clock12(t: string) {
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

export function dayWord(iso: string) {
  const diff = daysBetween(todayISO(), iso)
  if (diff === 0) return 'today'
  if (diff === 1) return 'tomorrow'
  return shortDate(iso).toLowerCase().replace(/^(\d+) (\w)/, (_, d, c) => `${d} ${c.toUpperCase()}`)
}

export const APPT_LABEL: Record<string, string> = {
  confirmed: 'Confirmed',
  checked_in: 'In Progress',
  scheduled: 'Scheduled',
}
