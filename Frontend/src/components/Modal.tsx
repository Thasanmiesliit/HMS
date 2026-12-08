import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Icon } from './Icon'

type Props = {
  title: string
  onClose: () => void
  small?: boolean
  alert?: boolean // true for confirm dialogs ("Delete this?")
  locked?: boolean // true while saving: stops Escape / backdrop from closing
  hideClose?: boolean
  subtitle?: string // grey line under the title
  icon?: ReactNode // coloured tile left of the title (Figma style)
  tint?: string // tile colour, any CSS background
  wide?: boolean
  children: ReactNode
}

// One window used everywhere: dark backdrop, Escape closes, Tab stays inside, focus returns afterwards.
export default function Modal({ title, onClose, small, alert, locked, hideClose, subtitle, icon, tint, wide, children }: Props) {
  const titleId = useId()
  // Remember who opened the window. This must be read during render, before autoFocus moves focus into it.
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  const box = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  const lockedRef = useRef(!!locked)
  useEffect(() => {
    closeRef.current = onClose
    lockedRef.current = !!locked
  })

  useEffect(() => {
    if (box.current && !box.current.contains(document.activeElement)) box.current.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !lockedRef.current) {
        closeRef.current()
        return
      }
      if (e.key !== 'Tab' || !box.current) return
      const items = box.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href]',
      )
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      opener?.focus?.()
    }
  }, [opener])

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && !lockedRef.current && closeRef.current()}>
      <div ref={box} tabIndex={-1} className={`modal ${small ? 'sm' : ''} ${wide ? 'wide' : ''}`} role={alert ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby={titleId}>
        <div className="m-head">
          {icon && <span className="m-ico" style={{ background: tint }}>{icon}</span>}
          <div className="m-ttl">
            <h2 id={titleId}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {icon && (
            <svg className="m-beat" viewBox="0 0 150 56" aria-hidden="true"><path pathLength="1" d="M0 34h46l8-8 8 8h20l7 4 9-30 10 46 8-20h34" /></svg>
          )}
          {!hideClose && (
            <button className="x" onClick={onClose} disabled={locked} aria-label="Close"><Icon name="close" /></button>
          )}
        </div>
        {children}
      </div>
    </div>
  )
}
