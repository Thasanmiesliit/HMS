import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { api, UNAUTH_EVENT } from '../api'
import type { AuthUser } from '../api'

type Auth = { user: AuthUser | null; ready: boolean; login: (username: string, password: string) => Promise<void>; logout: () => Promise<void> }
const Ctx = createContext<Auth | null>(null)

// Holds "who is signed in" for the whole app
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true
    api.me().then((r) => alive && setUser(r.user), () => {}).finally(() => alive && setReady(true))
    const ended = () => setUser(null) // any request that comes back "401" signs the person out here
    window.addEventListener(UNAUTH_EVENT, ended)
    return () => { alive = false; window.removeEventListener(UNAUTH_EVENT, ended) }
  }, [])

  const login = useCallback(async (username: string, password: string) => { setUser((await api.login(username, password)).user) }, [])
  const logout = useCallback(async () => { try { await api.logout() } catch { /* already signed out */ } setUser(null) }, [])
  const value = useMemo(() => ({ user, ready, login, logout }), [user, ready, login, logout])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth(): Auth {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth must be used inside <AuthProvider>')
  return c
}

// Pages inside this are only for signed-in people; everyone else is sent to the Login page
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth()
  const loc = useLocation()
  if (!ready) return <div className="boot" role="status" aria-label="Loading"><span /></div>
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />
  return <>{children}</>
}

// "Dr. Robert Chen" -> "Dr" in the little avatar, "Amanda Smith" -> "AS"
export function avatarText(name: string): string {
  if (/^dr\.?\s/i.test(name)) return 'Dr'
  const w = name.trim().split(/\s+/).filter(Boolean)
  return ((w[0]?.[0] ?? '') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase()
}

// "Dr. Robert Chen" -> "Dr. Chen", "Amanda Smith" -> "Amanda"
export function greetingName(name: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean)
  if (w.length === 0) return 'there'
  return /^dr\.?$/i.test(w[0]) && w.length > 1 ? `Dr. ${w[w.length - 1]}` : w[0]
}

// Titles are taken off the stored name and replaced by the signed-in role, so every account reads the same way:
// admin -> "Admin", nurse "Emma Watson" -> "Nurse Emma", doctor "Dr. Emily Watson" -> "Dr. Emily"
const HONORIFIC = /^(dr|prof|mr|mrs|ms|miss|nurse|sister)\.?\s+/i
const ROLE_TITLE: Record<string, string> = { admin: 'Admin', doctor: 'Dr.', nurse: 'Nurse', attendant: 'Attendant', staff: 'Staff' }
export function plainName(name: string): string {
  let n = name.trim()
  while (HONORIFIC.test(n)) n = n.replace(HONORIFIC, '')
  return n
}
export function displayName(user: { name: string; role: string } | null | undefined): string {
  if (!user) return ''
  if (user.role === 'admin') return 'Admin'   // the administrator is shown as just "Admin"
  const first = plainName(user.name).split(/\s+/)[0] || user.name
  return `${ROLE_TITLE[user.role] ?? 'Staff'} ${first}`
}
export function userInitials(name: string): string {
  const w = plainName(name).split(/\s+/).filter(Boolean)
  if (w.length === 1) return w[0].slice(0, 2).toUpperCase()   // "Fernando" -> "FE"
  return ((w[0]?.[0] ?? '') + w[w.length - 1][0]).toUpperCase()
}
