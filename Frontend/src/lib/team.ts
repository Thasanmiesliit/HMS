import type { Avatar, Doctor, Staff } from '../api'
import { accentFor } from './departments'

export type MemberType = 'doctor' | 'nurse' | 'attendant' | 'staff'

// One shape for anyone on the care team, so the add/edit window and the cards can treat them the same
export type Member = {
  type: MemberType
  id: number
  name: string
  title: string
  department: string
  years_experience: number
  status: 'on_duty' | 'in_surgery' | 'off_duty'
  shift_start: string
  shift_end: string
  phone: string | null
  email: string | null
  avatar: Avatar | null
  work_days?: string // doctors only
}
export type MemberInput = Omit<Member, 'id' | 'type'>

export const fromDoctor = (d: Doctor): Member => ({ ...d, type: 'doctor' })
export const fromStaff = (s: Staff): Member => ({ ...s, type: s.kind })

export const TYPE_LABEL: Record<MemberType, string> = { doctor: 'Doctor', nurse: 'Nurse', attendant: 'Attendant', staff: 'Staff' }

export const AVATARS: { value: Avatar; label: string; from: string; to: string }[] = [
  { value: 'blue', label: 'Blue', from: '#2dbaf2', to: '#3482ef' },
  { value: 'green', label: 'Green', from: '#29d39c', to: '#16b98f' },
  { value: 'orange', label: 'Orange', from: '#ff9827', to: '#ffbe23' },
  { value: 'purple', label: 'Purple', from: '#8b7bf0', to: '#b57cf5' },
]

// The avatar colour the person picked, or the department colour when they haven't
export function avatarBg(avatar: Avatar | null, department: string): string {
  const a = AVATARS.find((x) => x.value === avatar)
  if (a) return `linear-gradient(135deg, ${a.from}, ${a.to})`
  const d = accentFor(department)
  return `linear-gradient(90deg, ${d.from}, ${d.to})`
}

// "Dr. Emily Watson" -> "EW"
export const personInitials = (name: string) =>
  name.replace(/^dr\.?\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'

export const hoursText = (s: string, e: string) => `${s} – ${e}`

export type DutyStatus = Member['status']
export const STATUS_LABEL: Record<DutyStatus, string> = { on_duty: 'On Duty', in_surgery: 'In Surgery', off_duty: 'Off Duty' }
