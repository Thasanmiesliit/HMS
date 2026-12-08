import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { animate } from 'animejs'
import { notifApi, type Notice } from '../api'
import { useAuth } from '../lib/auth'
import { reduced } from '../lib/motion'
import { Icon } from './Icon'
import type { IconName } from './Icon'

const KIND_ICON: Record<Notice['kind'], IconName> = { stock: 'pill', lab: 'flask', billing: 'wallet', leave: 'calplus', appointment: 'cal' }

// "Read" items are remembered in this browser, per user. An alert gets a new id when its numbers change, so it comes back as unread.
const readKey = (uid: number | string) => `hms_read_notices_${uid}`
function loadRead(uid: number | string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(readKey(uid)) || '[]')) } catch { return new Set() }
}
function saveRead(uid: number | string, ids: Set<string>) {
  try { localStorage.setItem(readKey(uid), JSON.stringify([...ids].slice(-200))) } catch { /* ignore */ }
}

export default function NotificationBell() {
  const { user } = useAuth()
  const nav = useNavigate()
  const uid = user?.id ?? 0
  const [items, setItems] = useState<Notice[]>([])
  const [read, setRead] = useState<Set<string>>(() => loadRead(uid))
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    try { const r = await notifApi.list(); setItems(r.items); setFailed(false) } catch { setFailed(true) }
  }, [])

  useEffect(() => { setRead(loadRead(uid)) }, [uid])
  useEffect(() => { load(); const t = window.setInterval(load, 60000); return () => window.clearInterval(t) }, [load])

  // close on outside click / Escape
  useEffect(() => {
    if (!open) return
    const down = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [open])

  // slide-in animation; no inline style is left behind afterwards
  useEffect(() => {
    if (!open || reduced() || !panel.current) return
    const el = panel.current
    animate(el, { opacity: [0, 1], translateY: [-8, 0], scale: [0.97, 1], duration: 220, ease: 'outCubic',
      onComplete: () => { el.style.removeProperty('opacity'); el.style.removeProperty('transform') } })
  }, [open])

  const unread = items.filter((n) => !read.has(n.id))
  const toggle = () => { if (!open) load(); setOpen((o) => !o) }
  const markAll = () => { const s = new Set([...read, ...items.map((n) => n.id)]); setRead(s); saveRead(uid, s) }
  const go = (n: Notice) => {
    const s = new Set(read); s.add(n.id); setRead(s); saveRead(uid, s)
    setOpen(false); nav(n.to)
  }
  const hasDanger = unread.some((n) => n.level === 'danger')

  return (
    <div className="nt-wrap" ref={wrap}>
      <button type="button" className={'bell' + (open ? ' on' : '')} aria-label={unread.length ? `Notifications, ${unread.length} unread` : 'Notifications'}
        aria-haspopup="dialog" aria-expanded={open} onClick={toggle}>
        <Icon name="bell" />
        {unread.length > 0 && <span className={'nt-badge' + (hasDanger ? ' red' : '')}>{unread.length > 9 ? '9+' : unread.length}</span>}
      </button>
      {open && (
        <div className="nt-panel" role="dialog" aria-label="Notifications" ref={panel}>
          <div className="nt-head">
            <b>Notifications</b>
            {unread.length > 0 ? <button type="button" className="nt-mark" onClick={markAll}>Mark all as read</button> : <span className="nt-allread">All caught up</span>}
          </div>
          <div className="nt-list">
            {failed && items.length === 0 && <p className="nt-empty">Could not load notifications. Please try again in a moment.</p>}
            {!failed && items.length === 0 && (
              <div className="nt-empty"><span className="nt-ok"><Icon name="check" /></span>Nothing needs your attention right now.</div>
            )}
            {items.map((n) => (
              <button type="button" key={n.id} className={'nt-item ' + n.level + (read.has(n.id) ? ' seen' : '')} onClick={() => go(n)}>
                <span className="nt-ic"><Icon name={KIND_ICON[n.kind]} /></span>
                <span className="nt-tx"><b>{n.title}</b><small>{n.text}</small></span>
                {!read.has(n.id) && <i className="nt-dot" aria-hidden="true" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
