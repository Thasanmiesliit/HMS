import { useEffect, useRef, useState } from 'react'
import { animate } from 'animejs'
import { getTheme, setTheme, type Theme } from '../lib/theme'
import { reduced } from '../lib/motion'

// Sliding switch with a sun and a moon. The knob glides across and the icons spin when the theme changes.
export default function ThemeToggle() {
  const [theme, setT] = useState<Theme>(getTheme())
  const knob = useRef<HTMLSpanElement>(null)
  const first = useRef(true)

  useEffect(() => {
    if (first.current) { first.current = false; return }
    if (reduced() || !knob.current) return
    animate(knob.current, { scale: [{ to: 0.82, duration: 110 }, { to: 1, duration: 260, ease: 'outBack' }], onComplete: () => { if (knob.current) knob.current.style.transform = '' } })
  }, [theme])

  const light = theme === 'light'
  const flip = () => {
    const next: Theme = light ? 'dark' : 'light'
    document.documentElement.classList.add('theme-fade')
    setTheme(next); setT(next)
    window.setTimeout(() => document.documentElement.classList.remove('theme-fade'), 450)
  }

  return (
    <button type="button" className={'thm' + (light ? ' on' : '')} role="switch" aria-checked={light}
      aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'} title={light ? 'Switch to dark theme' : 'Switch to light theme'} onClick={flip}>
      <svg className="thm-bg thm-bg-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
      <svg className="thm-bg thm-bg-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" /></svg>
      <span className="thm-k" ref={knob}>
        <svg className="thm-i thm-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" /></svg>
        <svg className="thm-i thm-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
      </span>
    </button>
  )
}
