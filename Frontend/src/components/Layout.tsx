import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth, displayName, userInitials } from '../lib/auth'
import NotificationBell from './NotificationBell'
import SearchBox from './SearchBox'
import { canOpen, moduleOf } from '../lib/access'
import { startAutoMotion } from '../lib/autoMotion'
import { api } from '../api'
import { APPT_EVENT } from '../lib/appointments'
import { Icon } from './Icon'
import type { IconName } from './Icon'
import ThemeToggle from './ThemeToggle'

// One list drives the sidebar. To add a module later: add a line here and a <Route> in App.tsx.
export const modules: { to: string; label: string; icon: IconName }[] = [
  { to: '/dashboard', label: 'Dashboard', icon: 'grid' },
  { to: '/patients', label: 'Patient Management', icon: 'users' },
  { to: '/appointments', label: 'Appointments', icon: 'cal' },
  { to: '/doctors', label: 'Doctors & Staff', icon: 'steth' },
  { to: '/emr', label: 'EMR & Laboratory', icon: 'flask' },
  { to: '/pharmacy', label: 'Pharmacy Inventory', icon: 'pill' },
  { to: '/billing', label: 'Billing & Payments', icon: 'wallet' },
  { to: '/reports', label: 'Reports & Analytics', icon: 'chart' },
]

// Number shown next to "Appointments": today's visits that are not cancelled
function useTodayCount() {
  const [n, setN] = useState<number | null>(null)
  useEffect(() => {
    let alive = true
    const load = () => api.apptSummary().then((s) => alive && setN(s.today_total), () => alive && setN(null))
    load()
    window.addEventListener(APPT_EVENT, load)
    window.addEventListener('focus', load)
    return () => { alive = false; window.removeEventListener(APPT_EVENT, load); window.removeEventListener('focus', load) }
  }, [])
  return n
}

export default function Layout() {
  const todayCount = useTodayCount()
  const { user, logout } = useAuth()
  const nav = useNavigate()
  useEffect(() => startAutoMotion(), [])
  const { pathname } = useLocation()
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="logo">
            <svg className="i" width="20" height="20" style={{ strokeWidth: 2.4 }} viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </div>
          <div>
            <b>ABC Hospital</b>
            <small>Hospital Management System</small>
          </div>
        </div>
        <nav aria-label="Modules">
          {modules.filter((m) => canOpen(user?.role, moduleOf(m.to) ?? 'dashboard')).map((m) => (
            <NavLink key={m.to} to={m.to} className={({ isActive }) => (isActive || (m.to === '/dashboard' && pathname === '/audit') ? 'on' : '')}>
              <Icon name={m.icon} />
              {m.label}
              {m.to === '/appointments' && todayCount !== null && todayCount > 0 && (
                <span className="nbadge" aria-label={`${todayCount} appointments today`}>{todayCount}</span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="side-card">
          <div className="row"><span className="pulse" />System Status: Online</div>
          <small>Last backup 02:00 AM · all services healthy</small>
        </div>
      </aside>

      <div className="col">
        <header className="top">
          <SearchBox />
          <div className="sp" />
          <ThemeToggle />
          <NotificationBell />
          <div className="me">
            <div className="av">{userInitials(user?.name ?? '')}</div>
            <div><b>{displayName(user)}</b><small>{user?.name}</small></div>
          </div>
          <button className="pwr x" aria-label="Sign out" title="Sign out" onClick={async () => { await logout(); nav('/login', { replace: true }) }}><Icon name="power" /></button>
        </header>
        <main>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
