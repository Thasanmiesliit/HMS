import { Navigate, Route, Routes } from 'react-router-dom'
import Layout, { modules } from './components/Layout'
import Patients from './pages/Patients'
import Doctors from './pages/Doctors'
import Appointments from './pages/Appointments'
import AllAppointments from './pages/AllAppointments'
import Emr from './pages/Emr'
import ComingSoon from './pages/ComingSoon'
import Pharmacy from './pages/Pharmacy'
import Billing from './pages/Billing'
import Reports from './pages/Reports'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import DoctorProfile from './pages/DoctorProfile'
import Audit from './pages/Audit'
import Gate from './components/Gate'
import { RequireAuth } from './lib/auth'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/audit" element={<Gate mod="audit"><Audit /></Gate>} />
        <Route path="/patients" element={<Patients />} />
        <Route path="/doctors" element={<Doctors />} />
        <Route path="/doctors/:id" element={<DoctorProfile />} />
        <Route path="/appointments" element={<Appointments />} />
        <Route path="/appointments/all" element={<AllAppointments />} />
        <Route path="/emr" element={<Gate mod="emr"><Emr /></Gate>} />
        <Route path="/pharmacy" element={<Gate mod="pharmacy"><Pharmacy /></Gate>} />
        <Route path="/billing" element={<Gate mod="billing"><Billing /></Gate>} />
        <Route path="/reports" element={<Gate mod="reports"><Reports /></Gate>} />
        {/* every other module shows a placeholder until we build it */}
        {modules
          .filter((m) => !['/dashboard', '/patients', '/doctors', '/appointments', '/emr', '/pharmacy', '/billing', '/reports'].includes(m.to))
          .map((m) => (
            <Route key={m.to} path={m.to} element={<ComingSoon title={m.label} />} />
          ))}
        <Route path="*" element={<ComingSoon title="Page not found" />} />
      </Route>
    </Routes>
  )
}
