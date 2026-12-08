// Mirrors Backend/lib/access.js: it decides what to SHOW. The server is what actually enforces it.
import { useAuth } from './auth'

export type Mod = 'dashboard' | 'patients' | 'appointments' | 'team' | 'emr' | 'pharmacy' | 'billing' | 'reports' | 'audit'
const ALL = ['admin', 'doctor', 'nurse', 'attendant', 'staff']

const OPEN: Record<Mod, string[]> = {
  dashboard: ALL, patients: ALL, appointments: ALL, team: ALL,
  emr: ['admin', 'doctor', 'nurse', 'staff'],
  pharmacy: ['admin', 'doctor', 'nurse', 'staff'],
  billing: ['admin', 'staff'], reports: ['admin'], audit: ['admin'],
}
const CHANGE: Partial<Record<Mod, string[]>> = { team: ['admin'], emr: ['admin', 'doctor', 'nurse'], pharmacy: ['admin', 'nurse', 'staff'] }

export const canOpen = (role: string | undefined, mod: Mod) => !!role && OPEN[mod].includes(role)
export const canChange = (role: string | undefined, mod: Mod) => !!role && (CHANGE[mod] ?? OPEN[mod]).includes(role)

// which module a URL belongs to
export function moduleOf(path: string): Mod | null {
  const seg = path.split('?')[0].split('/')[1] ?? ''
  if (seg === 'doctors') return 'team'
  return (['dashboard', 'patients', 'appointments', 'emr', 'pharmacy', 'billing', 'reports', 'audit'] as Mod[]).find((m) => m === seg) ?? null
}

// Use in a component:  const { open, change } = useAccess();  change('team') -> may this person edit the team?
export function useAccess() {
  const role = useAuth().user?.role
  return { role, open: (m: Mod) => canOpen(role, m), change: (m: Mod) => canChange(role, m) }
}
