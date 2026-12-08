import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { searchApi, type SearchGroup, type SearchHit } from '../api'
import { Icon } from './Icon'
import type { IconName } from './Icon'

const ICON: Record<SearchHit['kind'], IconName> = { patient: 'user', doctor: 'steth', staff: 'users', appointment: 'cal', emr: 'file', lab: 'flask', medicine: 'pill', invoice: 'receipt' }

// Top-bar search. Type 2+ letters: results are grouped, use ↑ ↓ Enter, Esc closes. Ctrl+K or "/" focuses it from anywhere.
export default function SearchBox() {
  const nav = useNavigate()
  const listId = useId()
  const input = useRef<HTMLInputElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [groups, setGroups] = useState<SearchGroup[]>([])
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const [active, setActive] = useState(0)

  const flat = groups.flatMap((g) => g.items)
  const term = q.trim()

  // search a moment after typing stops; ignore answers that arrive late
  useEffect(() => {
    if (term.length < 2) { setGroups([]); setState('idle'); return }
    setState('loading')
    let stale = false
    const t = window.setTimeout(() => {
      searchApi.find(term).then(
        (r) => { if (!stale) { setGroups(r.groups); setState('done'); setActive(0) } },
        () => { if (!stale) setState('error') },
      )
    }, 250)
    return () => { stale = true; window.clearTimeout(t) }
  }, [term])

  // shortcuts + click outside
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName) || (e.target as HTMLElement)?.isContentEditable
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); input.current?.focus(); input.current?.select(); setOpen(true) }
    }
    const down = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('keydown', key); document.addEventListener('mousedown', down)
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('mousedown', down) }
  }, [])

  const go = (h: SearchHit) => { setOpen(false); setQ(''); input.current?.blur(); nav(h.to) }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { if (open) { e.preventDefault(); setOpen(false) } else setQ(''); return }
    if (!flat.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => (a + 1) % flat.length) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a - 1 + flat.length) % flat.length) }
    else if (e.key === 'Enter') { e.preventDefault(); const h = flat[active]; if (h) go(h) }
  }
  useEffect(() => { document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' }) }, [active, listId])

  const showPanel = open && term.length >= 2
  let idx = -1
  return (
    <div className="search" ref={wrap}>
      <input ref={input} type="search" value={q} placeholder="Search patients, doctors, records..." aria-label="Search patients, doctors, records"
        role="combobox" aria-expanded={showPanel} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={showPanel && flat.length ? `${listId}-${active}` : undefined}
        autoComplete="off" maxLength={60}
        onChange={(e) => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onKeyDown={onKey} />
      <Icon name="search" />
      {!q && <kbd className="sr-k" aria-hidden="true">Ctrl K</kbd>}
      {showPanel && (
        <div className="sr-panel" id={listId} role="listbox" aria-label="Search results">
          {state === 'loading' && flat.length === 0 && <p className="sr-msg">Searching…</p>}
          {state === 'error' && <p className="sr-msg">Search is not available right now. Please try again.</p>}
          {state === 'done' && flat.length === 0 && <p className="sr-msg">No results for <b>“{term}”</b>.</p>}
          {groups.map((g) => (
            <div key={g.key} className="sr-group">
              <div className="sr-gh">{g.label}</div>
              {g.items.map((h) => {
                idx += 1
                const i = idx
                return (
                  <button type="button" key={h.id} id={`${listId}-${i}`} role="option" aria-selected={i === active} className={'sr-item' + (i === active ? ' on' : '')}
                    onMouseEnter={() => setActive(i)} onClick={() => go(h)}>
                    <span className="sr-ic"><Icon name={ICON[h.kind]} size={16} /></span>
                    <span className="sr-tx"><b>{h.title}</b><small>{h.sub}</small></span>
                  </button>
                )
              })}
            </div>
          ))}
          <div className="sr-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span></div>
        </div>
      )}
    </div>
  )
}
