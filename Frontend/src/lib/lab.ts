import type { LabStatus } from '../api'

export const LAB_LABEL: Record<LabStatus, string> = { requested: 'Requested', sample_collected: 'Sample Collected', completed: 'Completed' }
export const LAB_ORDER: LabStatus[] = ['requested', 'sample_collected', 'completed']

// "2026-11-24T10:30" -> "24 Nov, 10:30 AM"
export function labWhen(iso: string | null): string {
  if (!iso) return '—'
  const [d, t] = iso.split('T')
  const [y, m, day] = d.split('-').map(Number)
  const mon = new Date(Date.UTC(y, m - 1, day)).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })
  const [hh, mm] = t.split(':').map(Number)
  return `${day} ${mon}, ${hh % 12 || 12}:${String(mm).padStart(2, '0')} ${hh >= 12 ? 'PM' : 'AM'}`
}

export const nowHHMM = () => {
  const n = new Date()
  return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`
}
