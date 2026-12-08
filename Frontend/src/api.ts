// All talking to the backend happens here, so pages never repeat fetch code.

export type PatientType = 'outpatient' | 'inpatient'

export type NextAppointment = { id: number; date: string; time: string; status: string; doctor: string; department: string }
export type Admission = { ward: string; bed: string; admitted_on: string }

export type Patient = {
  id: number
  patient_code: string
  name: string
  age: number | null
  gender: string | null // 'M' | 'F'
  blood_group: string | null
  phone: string | null
  department: string | null
  patient_type: PatientType
  created_at: string
  next_appointment: NextAppointment | null
  admission: Admission | null // only while the patient is admitted
}

// What the form sends (id, patient_code and created_at are made by the server)
export type PatientInput = {
  name: string
  age: number
  gender: 'M' | 'F'
  blood_group: string | null
  phone: string | null
  department: string | null
}

export type PatientQuery = { q: string; department: string; blood: string; type: '' | PatientType; page: number }

export type PatientPage = {
  items: Patient[]
  total: number
  page: number
  pages: number
  page_size: number
  blood_counts: Record<string, number>
  registered: number
  new_this_month: number
  departments: string[]
}

export type HistoryKind = 'upcoming' | 'visit' | 'stay' | 'doc' | 'lab' | 'test' | 'treatment'
export type HistoryItem = {
  key: string
  kind: HistoryKind
  date: string // "2026-10-13"
  time: string | null // "09:30"
  status: string | null
  title: string
  subtitle: string
  doc_id?: number
  detail?: string | null // treatment: the prescription
}
export type PatientHistory = { items: HistoryItem[]; last_visit: HistoryItem | null }

export type Appointment = {
  id: number
  patient_id: number
  patient_name: string
  patient_code: string
  doctor_id: number
  doctor_name: string
  department: string
  date: string // "2026-10-13"
  time: string // "09:30"
  end_time: string // "10:15"
  status: ApptStatus
}
export type ApptQuery = { date: string; status: '' | ApptStatus; doctor_id: string; q: string; page: number; limit: number }
export type ApptPage = {
  items: Appointment[]
  total: number
  page: number
  pages: number
  page_size: number
  counts: Record<ApptStatus | 'all', number>
}
export type ApptSummary = { date: string; today_total: number; open_slots: number; next_up: { patient: string; time: string } | null }
export type ScheduleAppt = { id: number; patient: string; time: string; end_time: string; status: ApptStatus }
export type ScheduleDoctor = {
  id: number
  name: string
  title: string
  department: string
  on_leave: boolean
  appointments: ScheduleAppt[]
  afternoon: { open: string[]; booked: ScheduleAppt[] }
}
export type Schedule = { date: string; is_today: boolean; axis: { start: string; end: string }; doctors: ScheduleDoctor[]; open_total: number }
export type Availability = { duration: number; first: string; last: string; busy: { id: number; time: string; who: 'doctor' | 'patient' }[] }
export type CalendarDay = { date: string; count: number }
export type BookInput = { patient_id: number; doctor_id: number; date: string; time: string }
export type EditApptInput = { doctor_id: number; date: string; time: string; status: ApptStatus }

// ---- EMR and laboratory ----
export type LabStatus = 'requested' | 'sample_collected' | 'completed'
export type LabPriority = 'routine' | 'urgent'
export type LabParam = { name: string; unit: string; hint: string }
export type LabCatalog = { tests: { name: string; params: LabParam[] }[]; sample_types: string[] }
export type LabResultValue = { name: string; value: number; unit: string }
export type LabTest = {
  id: number
  patient_id: number
  patient_name: string
  patient_code: string
  patient_age: number | null
  patient_gender: string | null
  test_name: string
  priority: LabPriority
  notes: string | null
  status: LabStatus
  requested_at: string // "2026-11-24T10:30"
  sample_type: string | null
  collected_by: string | null
  collected_at: string | null
  results: LabResultValue[] | null
  remarks: string | null
  completed_at: string | null
}
export type LabPage = { items: LabTest[]; total: number; page: number; pages: number; page_size: number; counts: Record<LabStatus | 'all', number> }
export type EmrInput = { patient_id: number; doctor_id: number | null; diagnosis: string; prescription: string }

export type DoctorStatus = 'on_duty' | 'in_surgery' | 'off_duty'
export type ApptStatus = 'scheduled' | 'confirmed' | 'checked_in' | 'in_progress' | 'completed' | 'cancelled'
export type AppointmentStatus = ApptStatus // (name used by the Doctors page)

// An appointment today, as shown on the doctor's shift bar
export type DoctorAppointment = { id: number; time: string; status: AppointmentStatus; patient: string }

export type Doctor = {
  id: number
  name: string
  title: string
  department: string
  years_experience: number
  status: DoctorStatus
  shift_start: string // "09:00"
  shift_end: string // "13:00"
  phone: string | null
  email: string | null
  avatar: Avatar | null
  work_days: string // seven 0/1 characters, Monday first ("1111100" = Monday to Friday)
  appointments: DoctorAppointment[]
}

export type DoctorInput = Omit<Doctor, 'id' | 'appointments' | 'work_days'> & { work_days?: string }

// ---- nurses, attendants and other staff ----
export type Avatar = 'blue' | 'green' | 'orange' | 'purple'
export type StaffKind = 'nurse' | 'attendant' | 'staff'
export type Staff = {
  id: number
  kind: StaffKind
  name: string
  title: string
  department: string
  years_experience: number
  status: 'on_duty' | 'off_duty'
  shift_start: string
  shift_end: string
  phone: string | null
  email: string | null
  avatar: Avatar | null
}
export type StaffInput = Omit<Staff, 'id'>
export type StaffList = { items: Staff[]; counts: Record<'all' | StaffKind, number> }

// ---- attendance ----
export type PersonKind = 'doctor' | 'staff'
export type AttStatus = 'present' | 'late' | 'absent' | 'on_leave' | 'not_marked'
export type AttendanceRow = {
  kind: PersonKind
  id: number
  name: string
  position: string
  department: string
  role: string // Doctor | Nurse | Attendant | Staff
  shift_start: string
  shift_end: string
  check_in: string | null
  check_out: string | null
  absent: boolean
  on_leave: boolean
  status: AttStatus
}
export type AttendanceDay = {
  date: string
  is_today: boolean
  now: string
  grace: number
  counts: Record<AttStatus | 'all', number>
  items: AttendanceRow[]
}
export type AttQuery = { date: string; status: '' | AttStatus; kind: string; q: string }
export type AttAction = 'check_in' | 'check_out' | 'absent' | 'clear'

// ---- leave ----
export type LeaveType = 'annual' | 'sick' | 'casual' | 'other'
export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'
export type LeaveRequest = {
  id: number
  person_kind: PersonKind
  person_id: number
  person_name: string
  department: string
  role: string
  leave_type: LeaveType
  from_date: string
  to_date: string
  days: number
  reason: string
  status: LeaveStatus
  requested_on: string
}
export type LeaveQuery = { status: '' | LeaveStatus; q: string; page: number }
export type LeavePage = {
  items: LeaveRequest[]
  total: number
  page: number
  pages: number
  page_size: number
  counts: Record<LeaveStatus | 'all', number>
  away_today: number
}
export type LeaveInput = { person_kind: PersonKind; person_id: number; leave_type: LeaveType; from_date: string; to_date: string; reason: string }

// ---- pharmacy ----
export type Medicine = {
  id: number; name: string; strength: string; category: string; stock: number; unit_price: number
  reorder_level: number; expiry: string; expired: boolean; low: boolean; on_order: number
}
export type PharmacyStats = { medicines: number; total_units: number; stock_value: number; low: number; expired: number; breakdown: number[]; max_stock: number; max_name: string | null }
export type PharmacyPage = {
  items: Medicine[]; total: number; page: number; pages: number; stats: PharmacyStats
  attention: { medicine: Medicine; more: number } | null
  categories: string[]; all_categories: string[]; reasons: string[]
}
export type RxLatest = { prescription: string; recorded_on: string; doctor: string | null } | null

// ---- billing ----
export type ChargeKind = 'consultation' | 'laboratory' | 'pharmacy' | 'admission'
export type PayMethod = 'cash' | 'card'
export type Invoice = {
  id: number; code: string; patient_id: number; patient_name: string; patient_code: string
  total: number; paid: number; balance: number; status: 'paid' | 'pending'; created_on: string
  items: { kind: ChargeKind; detail: string; amount: number }[]
  payments: { id: number; amount: number; date: string; method: PayMethod }[]
}
export type BillingStats = { count: number; paid_count: number; pending_count: number; billed: number; collected: number; outstanding: number; percent: number }
export type BillingPage = { items: Invoice[]; total: number; page: number; pages: number; stats: BillingStats }
export type Charge = { count: number; amount: number; detail: string; note: string }
export type ChargeSet = { patient: { id: number; name: string }; charges: Record<ChargeKind, Charge> }

// ---- reports ----
export type StaffDay = 'present' | 'late' | 'absent' | 'on_leave' | 'not_marked'
export type ReportsSummary = {
  patients: { total: number; this_month: number; last_month: number; change_pct: number | null; months: { label: string; n: number }[] }
  financial: { billed: number; invoices: number; today: number; yesterday: number; change_pct: number | null; spark: { label: string; cumulative: number }[] }
  pharmacy: { tracked: number; low: number; units: number; slices: { name: string; strength: string; stock: number; low: boolean }[] }
  appointments: { total: number; completed: number; in_progress: number; checked_in: number; upcoming: number; cancelled: number }
  laboratory: { total: number; requested: number; sample_collected: number; completed: number }
  staff: { total: number; counts: Record<StaffDay, number>; dots: { name: string; status: StaffDay }[] }
}
export type ReportKey = 'patients' | 'financial' | 'pharmacy' | 'appointments' | 'laboratory' | 'staff'
export type ReportSection = { title: string; columns: string[]; rows: string[][]; note: string | null; kind?: 'kpi' }
export type Report = { key: ReportKey; title: string; generated_at: string; sections: ReportSection[] }

export const UNAUTH_EVENT = 'hms-unauthorized'
export type AuthUser = { id: number; kind: 'admin' | 'doctor' | 'staff'; name: string; role: string; role_label: string; email: string | null }

// Hosted build: the site and API share one address, so '/api' is enough. Local dev (npm run dev) talks to port 5000.
const BASE: string = import.meta.env.VITE_API_URL ?? (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api')

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    // JSON bodies need a header; file uploads (FormData) must NOT set one, the browser does it
    const isJson = typeof init?.body === 'string'
    // credentials: 'include' sends the sign-in cookie to the backend
    res = await fetch(BASE + path, { ...init, credentials: 'include', headers: isJson ? { 'Content-Type': 'application/json' } : undefined })
  } catch {
    throw new Error("Can't reach the server. Is the backend running?")
  }
  const data = await res.json().catch(() => null)
  // the session ended (or never existed): tell the app to show the Login page
  if (res.status === 401 && path !== '/auth/login') window.dispatchEvent(new Event(UNAUTH_EVENT))
  if (!res.ok) throw new Error(data?.error ?? `Request failed (${res.status})`)
  return data as T
}

export type AuditRow = { id: number; at: string; user: string | null; role: string | null; action: string; record: string | null; detail: string | null }
export type AuditPage = { rows: AuditRow[]; total: number; page: number; pages: number; per_page: number; users: string[] }

export const api = {
  audit: (q: { user?: string; date?: string; page?: number }) => {
    const p = new URLSearchParams()
    if (q.user) p.set('user', q.user)
    if (q.date) p.set('date', q.date)
    p.set('page', String(q.page ?? 1))
    return request<AuditPage>(`/audit?${p}`)
  },
  clearAudit: (what: 'all' | 'older') => request<{ deleted: number }>(`/audit?${what === 'all' ? 'all=1' : 'older=2weeks'}`, { method: 'DELETE' }),
  listPatients: (f: PatientQuery) => {
    const p = new URLSearchParams()
    if (f.q.trim()) p.set('q', f.q.trim())
    if (f.department) p.set('department', f.department)
    if (f.blood) p.set('blood', f.blood)
    if (f.type) p.set('type', f.type)
    p.set('page', String(f.page))
    return request<PatientPage>(`/patients?${p}`)
  },
  createPatient: (p: PatientInput) => request<Patient>('/patients', { method: 'POST', body: JSON.stringify(p) }),
  updatePatient: (id: number, p: PatientInput) =>
    request<Patient>(`/patients/${id}`, { method: 'PUT', body: JSON.stringify(p) }),
  admitPatient: (id: number, body: { ward: string; bed: string; date: string }) =>
    request<Patient>(`/patients/${id}/admit`, { method: 'POST', body: JSON.stringify(body) }),
  dischargePatient: (id: number, date: string) =>
    request<Patient>(`/patients/${id}/discharge`, { method: 'POST', body: JSON.stringify({ date }) }),
  patientHistory: (id: number) => request<PatientHistory>(`/patients/${id}/history`),
  uploadDocument: (id: number, form: FormData) =>
    request<{ id: number; title: string }>(`/patients/${id}/documents`, { method: 'POST', body: form }),
  // ---- appointments ----
  listAppointments: (f: ApptQuery) => {
    const p = new URLSearchParams()
    if (f.date) p.set('date', f.date)
    if (f.status) p.set('status', f.status)
    if (f.doctor_id) p.set('doctor_id', f.doctor_id)
    if (f.q.trim()) p.set('q', f.q.trim())
    p.set('page', String(f.page))
    p.set('limit', String(f.limit))
    return request<ApptPage>(`/appointments?${p}`)
  },
  apptSummary: () => request<ApptSummary>('/appointments/summary'),
  apptCalendar: (month: string) => request<CalendarDay[]>(`/appointments/calendar?month=${month}`),
  apptSchedule: (date: string) => request<Schedule>(`/appointments/schedule?date=${date}`),
  apptAvailability: (q: { doctor_id: number; date: string; patient_id?: number; exclude?: number }) => {
    const p = new URLSearchParams({ doctor_id: String(q.doctor_id), date: q.date })
    if (q.patient_id) p.set('patient_id', String(q.patient_id))
    if (q.exclude) p.set('exclude', String(q.exclude))
    return request<Availability>(`/appointments/availability?${p}`)
  },
  getAppointment: (id: number) => request<Appointment>(`/appointments/${id}`),
  bookAppointment: (b: BookInput) => request<Appointment>('/appointments', { method: 'POST', body: JSON.stringify(b) }),
  editAppointment: (id: number, b: EditApptInput) =>
    request<Appointment>(`/appointments/${id}`, { method: 'PUT', body: JSON.stringify(b) }),
  setApptStatus: (id: number, status: ApptStatus) =>
    request<Appointment>(`/appointments/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  getPatient: (id: number) => request<Patient>(`/patients/${id}`),
  documentUrl: (docId: number) => `${BASE}/patients/documents/${docId}/file`,

  listDoctors: () => request<Doctor[]>('/doctors'),
  createDoctor: (d: DoctorInput) => request<Doctor>('/doctors', { method: 'POST', body: JSON.stringify(d) }),
  updateDoctor: (id: number, d: DoctorInput) =>
    request<Doctor>(`/doctors/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
  deleteDoctor: (id: number) => request<{ ok: boolean }>(`/doctors/${id}`, { method: 'DELETE' }),
  setDoctorPassword: (id: number, password: string) =>
    request<{ ok: boolean }>(`/doctors/${id}/password`, { method: 'POST', body: JSON.stringify({ password }) }),

  // ---- EMR and laboratory ----
  emrContext: (patientId: number) => request<{ doctor_id: number | null }>(`/emr/context/${patientId}`),
  saveEmr: (b: EmrInput) => request<{ id: number }>('/emr', { method: 'POST', body: JSON.stringify(b) }),
  labCatalog: () => request<LabCatalog>('/lab/catalog'),
  listLab: (f: { status: '' | LabStatus; page: number }) => {
    const p = new URLSearchParams({ page: String(f.page) })
    if (f.status) p.set('status', f.status)
    return request<LabPage>(`/lab?${p}`)
  },
  requestLab: (b: { patient_id: number; test: string; priority: LabPriority; notes: string }) =>
    request<LabTest>('/lab', { method: 'POST', body: JSON.stringify(b) }),
  collectSample: (id: number, b: { sample_type: string; collected_by: string; time: string }) =>
    request<LabTest>(`/lab/${id}/collect`, { method: 'PATCH', body: JSON.stringify(b) }),
  saveLabResult: (id: number, b: { values: { name: string; value: string }[]; remarks: string }) =>
    request<LabTest>(`/lab/${id}/result`, { method: 'PATCH', body: JSON.stringify(b) }),

  // ---- pharmacy ----
  listPharmacy: (f: { category: string; page: number; q?: string }) => {
    const p = new URLSearchParams({ page: String(f.page) })
    if (f.q) p.set('q', f.q)
    if (f.category) p.set('category', f.category)
    return request<PharmacyPage>(`/pharmacy?${p}`)
  },
  availableMedicines: () => request<Medicine[]>('/pharmacy/available'),
  latestRx: (patientId: number) => request<RxLatest>(`/pharmacy/rx/${patientId}`),
  addMedicine: (b: { name: string; strength: string; category: string; stock: number; unit_price: string; expiry: string }) =>
    request<Medicine>('/pharmacy', { method: 'POST', body: JSON.stringify(b) }),
  restock: (id: number, b: { units: number; expiry: string }) =>
    request<Medicine>(`/pharmacy/${id}/restock`, { method: 'POST', body: JSON.stringify(b) }),
  orderMedicine: (id: number, b: { quantity: number; supplier: string; note: string }) =>
    request<{ order: { id: number; est_cost: number }; medicine: Medicine }>(`/pharmacy/${id}/order`, { method: 'POST', body: JSON.stringify(b) }),
  disposeMedicine: (id: number, b: { units: number; reason: string }) =>
    request<Medicine>(`/pharmacy/${id}/dispose`, { method: 'POST', body: JSON.stringify(b) }),
  dispense: (b: { patient_id: number; medicine_id: number; quantity: number }) =>
    request<{ dispense: { id: number; total: number }; patient: string; medicine: Medicine }>('/pharmacy/dispense', { method: 'POST', body: JSON.stringify(b) }),

  // ---- billing ----
  listInvoices: (f: { status: '' | 'paid' | 'pending'; page: number; q?: string }) => {
    const p = new URLSearchParams({ page: String(f.page) })
    if (f.q) p.set('q', f.q)
    if (f.status) p.set('status', f.status)
    return request<BillingPage>(`/billing?${p}`)
  },
  billCharges: (patientId: number) => request<ChargeSet>(`/billing/charges/${patientId}`),
  createInvoice: (b: { patient_id: number; charges: { kind: ChargeKind; amount: string }[] }) =>
    request<Invoice>('/billing', { method: 'POST', body: JSON.stringify(b) }),
  payInvoice: (id: number, b: { amount: string; date: string; method: PayMethod }) =>
    request<Invoice>(`/billing/${id}/pay`, { method: 'POST', body: JSON.stringify(b) }),

  // ---- reports ----
  me: () => request<{ user: AuthUser }>('/auth/me'),
  login: (username: string, password: string) => request<{ user: AuthUser }>('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  logout: () => request<{ ok: true }>('/auth/logout', { method: 'POST', body: '{}' }),
  doctorProfile: (id: number) => request<DoctorProfile>(`/doctors/${id}/profile`),
  dashboard: () => request<Dashboard>('/dashboard'),
  reportsSummary: () => request<ReportsSummary>('/reports/summary'),
  report: (key: ReportKey) => request<Report>(`/reports/${key}`),
  reportsAll: () => request<{ generated_at: string; reports: Report[] }>('/reports/all'),

  listStaff: () => request<StaffList>('/staff'),
  createStaff: (s: StaffInput) => request<Staff>('/staff', { method: 'POST', body: JSON.stringify(s) }),
  updateStaff: (id: number, s: StaffInput) => request<Staff>(`/staff/${id}`, { method: 'PUT', body: JSON.stringify(s) }),
  deleteStaff: (id: number) => request<{ ok: boolean }>(`/staff/${id}`, { method: 'DELETE' }),
  setStaffPassword: (id: number, password: string) =>
    request<{ ok: boolean }>(`/staff/${id}/password`, { method: 'POST', body: JSON.stringify({ password }) }),

  attendance: (f: AttQuery) => {
    const p = new URLSearchParams({ date: f.date })
    if (f.status) p.set('status', f.status)
    if (f.kind) p.set('kind', f.kind)
    if (f.q.trim()) p.set('q', f.q.trim())
    return request<AttendanceDay>(`/attendance?${p}`)
  },
  markAttendance: (b: { kind: PersonKind; id: number; date: string; action: AttAction; time?: string }) =>
    request<{ ok: boolean }>('/attendance/mark', { method: 'POST', body: JSON.stringify(b) }),

  listLeave: (f: LeaveQuery) => {
    const p = new URLSearchParams({ page: String(f.page) })
    if (f.status) p.set('status', f.status)
    if (f.q.trim()) p.set('q', f.q.trim())
    return request<LeavePage>(`/leave?${p}`)
  },
  requestLeave: (b: LeaveInput) => request<LeaveRequest>('/leave', { method: 'POST', body: JSON.stringify(b) }),
  setLeaveStatus: (id: number, status: 'approved' | 'rejected' | 'cancelled') =>
    request<LeaveRequest>(`/leave/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
}

// ---------- Top-bar search ----------
export type SearchHit = { id: string; kind: 'patient' | 'doctor' | 'staff' | 'appointment' | 'emr' | 'lab' | 'medicine' | 'invoice'; title: string; sub: string; to: string }
export type SearchGroup = { key: string; label: string; items: SearchHit[] }
export const searchApi = { find: (q: string) => request<{ q: string; groups: SearchGroup[] }>(`/search?q=${encodeURIComponent(q)}`) }

// ---------- Notifications (the bell) ----------
export type Notice = { id: string; kind: 'stock' | 'lab' | 'billing' | 'leave' | 'appointment'; level: 'danger' | 'warn' | 'info'; title: string; text: string; to: string }
export const notifApi = { list: () => request<{ generated_at: string; items: Notice[] }>('/notifications') }

// ---------- Dashboard ----------
export type Dashboard = {
  generated_at: string
  today: { total: number; pending: number; completed: number }
  metrics: {
    patients: { total: number; this_month: number; change_pct: number | null; spark: number[] }
    appointments: { total: number; pending: number; spark: number[] }
    revenue: { billed: number; today: number; change_pct: number | null; spark: number[] }
    lab: { open: number; urgent: number; spark: number[] }
    pharmacy: { low: number; spark: number[] }
  }
  flow: { days: { label: string; day: string; admissions: number; discharges: number }[]; avg_admissions: number; avg_discharges: number; peak: { label: string; admissions: number } | null; net: number }
  beds: { total: number; used: number; pct: number; wards: { ward: string; beds: number; used: number; pct: number }[] }
  appointments: { id: number; patient_id: number; patient: string; doctor: string; department: string; time: string; status: ApptStatus }[]
  alerts: { kind: 'stock' | 'lab'; level: 'danger' | 'warn'; title: string; text: string; to: string }[]
}

// ---------- Doctor profile ----------
export type ProfileAppt = { id: number; patient_id: number; patient: string; patient_code: string; status: ApptStatus; date: string; time: string; end_time: string }
export type DoctorProfile = {
  doctor: Omit<Doctor, 'appointments'>
  today: { date: string; works_today: boolean }
  appointments: ProfileAppt[]
  next: ProfileAppt | null
  week: { day: string; works: boolean; start: string; end: string; today: boolean }[]
}
