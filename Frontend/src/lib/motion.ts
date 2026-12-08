// All the anime.js animations live here, so every page uses the same timing and the same "reduced motion" rule.
// Anyone who has "reduce motion" switched on in their system settings sees the final state straight away.
import { animate, stagger } from 'animejs'

type Anim = { cancel: () => unknown } | null

export const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Cards and tiles slide up and fade in, one after another
export function reveal(targets: Iterable<Element>, delayMs = 0): Anim {
  const list = Array.from(targets)
  if (reduced() || list.length === 0) return null
  return animate(list, {
    opacity: [0, 1], translateY: [18, 0], duration: 650, ease: 'outCubic', delay: stagger(70, { start: delayMs }),
    // leave no inline opacity/transform behind: a leftover transform makes a stacking context that can hide dropdowns
    onComplete: () => list.forEach((e) => { const h = e as HTMLElement; h.style.removeProperty('opacity'); h.style.removeProperty('transform') }),
  })
}

// A number that counts up (or from the old value to the new one)
export function countTo(el: HTMLElement, from: number, to: number, format: (n: number) => string, onDone?: () => void, ms = 1100): Anim {
  if (reduced() || from === to) { el.textContent = format(to); onDone?.(); return null }
  const o = { v: from }
  return animate(o, {
    v: to, duration: ms, ease: 'outExpo',
    onUpdate: () => { el.textContent = format(Math.round(o.v)) },
    onComplete: () => { el.textContent = format(to); onDone?.() },
  })
}

// A line that draws itself. The <path> must have pathLength="1".
export function drawPath(path: SVGPathElement | null, delayMs = 0, ms = 1200): Anim {
  if (!path || reduced()) return null
  path.style.strokeDasharray = '1'
  return animate(path, { strokeDashoffset: [1, 0], duration: ms, delay: delayMs, ease: 'inOutCubic', onComplete: () => { path.style.strokeDasharray = 'none' } })
}

// A bar that grows to its width, for example "60%"
export function growBars(els: Iterable<HTMLElement>, delayMs = 0): Anim {
  const list = Array.from(els)
  if (reduced() || list.length === 0) return null
  const runs = list.map((e, i) => {
    const to = e.style.width || '0%'
    return animate(e, { width: ['0%', to], duration: 900, ease: 'outCubic', delay: delayMs + i * 80 })
  })
  return { cancel: () => runs.forEach((r) => r.cancel()) }
}

export function fadeIn(el: Element | null, delayMs = 0): Anim {
  if (!el || reduced()) return null
  return animate(el, { opacity: [0, 1], duration: 700, delay: delayMs, ease: 'outQuad' })
}
