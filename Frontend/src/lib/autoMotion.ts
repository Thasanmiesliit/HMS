// One watcher that gives anything NEW on screen a short entrance animation, on every page.
// New cards/rows slide up, modals pop in, toasts slide in, stock bars grow and stat numbers count up.
// Pages that animate themselves (they mark elements with data-reveal) are left alone.
// Nothing is animated when the person has "reduce motion" switched on.
import { animate } from 'animejs'
import { reduced } from './motion'

const RISE = '.pbanner, .dbanner, .prow, .acard, .dcard, .ph-card, .bl-card, .rp-card, .ltest, .ph-stat, .bl-collect, .lstats, .dtabrow, .addtile'
const MODAL = '.modal'
const OVERLAY = '.overlay'
const TOAST = '.toast'
const BAR = '.ph-bar i'
const COUNT = '.ph-stat strong'
const ALL = [RISE, MODAL, OVERLAY, TOAST, BAR, COUNT].join(',')

// remembered for the whole session, so React's development double-start does not replay entrances
const seen = new WeakSet<Element>()
const STEP = 55, MAX_STAGGER = 10   // ms between neighbours, and how many neighbours get a delay

function clear(el: HTMLElement, ...props: string[]) { props.forEach((p) => el.style.removeProperty(p)) }

// "Rs. 83,000.00" -> animate the number part inside the SAME text node React owns, so React can still update it later
function countText(el: HTMLElement) {
  const node = el.firstChild
  if (!node || node.nodeType !== 3 || el.childNodes.length !== 1) return
  const text = node.nodeValue ?? ''
  const m = /^(\D*?)(\d[\d,]*)(\.\d+)?(\D*)$/.exec(text)
  if (!m) return
  const [, pre, whole, dec = '', post] = m
  const target = Number(whole.replace(/,/g, '') + dec)
  if (!Number.isFinite(target) || target === 0 || target > 1e9) return
  const decimals = dec ? dec.length - 1 : 0
  const fmt = (n: number) => pre + n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + post
  let last = fmt(0)
  node.nodeValue = last
  const o = { v: 0 }
  animate(o, {
    v: target, duration: 1000, ease: 'outExpo',
    onUpdate: () => {
      if (node.nodeValue !== last) return          // React changed it meanwhile: don't fight it
      last = fmt(o.v); node.nodeValue = last
    },
    onComplete: () => { if (node.nodeValue === last) node.nodeValue = text },
  })
}

function play(list: Element[]) {
  // the page's own animations (data-reveal) and anything nested inside a modal are skipped
  const fresh = new Set(list)
  let n = 0
  for (const el of list) {
    const h = el as HTMLElement
    if (h.closest('[data-reveal]')) { clear(h, 'opacity'); continue }
    if (h.matches(MODAL)) {
      animate(h, { opacity: [0, 1], translateY: [14, 0], scale: [0.97, 1], duration: 320, ease: 'outCubic', onComplete: () => clear(h, 'opacity', 'transform', 'scale', 'translate') })
    } else if (h.matches(OVERLAY)) {
      animate(h, { opacity: [0, 1], duration: 220, ease: 'outQuad', onComplete: () => clear(h, 'opacity') })
    } else if (h.matches(TOAST)) {
      animate(h, { opacity: [0, 1], translateY: [16, 0], duration: 350, ease: 'outCubic', onComplete: () => clear(h, 'opacity', 'transform', 'translate') })
    } else if (h.matches(BAR)) {
      const to = h.style.width || '0%'
      h.style.transition = 'none'
      animate(h, { width: ['0%', to], duration: 800, delay: 150 + Math.min(n++, MAX_STAGGER) * 60, ease: 'outCubic', onComplete: () => clear(h, 'transition') })
    } else if (h.matches(COUNT)) {
      countText(h)
    } else if (h.matches(RISE)) {
      if (h.parentElement?.closest(RISE) && fresh.has(h.parentElement.closest(RISE) as Element)) { clear(h, 'opacity'); continue }  // its parent already rises
      if (h.closest(OVERLAY)) { clear(h, 'opacity'); continue }
      animate(h, { opacity: [0, 1], translateY: [16, 0], duration: 520, delay: Math.min(n++, MAX_STAGGER) * STEP, ease: 'outCubic', onComplete: () => clear(h, 'opacity', 'transform', 'translate') })
    }
  }
}

export function startAutoMotion(root: HTMLElement = document.body): () => void {
  if (reduced() || typeof MutationObserver === 'undefined') return () => {}
  const collect = (node: Node, out: Element[]) => {
    if (node.nodeType !== 1) return
    const el = node as Element
    const hits = el.matches(ALL) ? [el, ...el.querySelectorAll(ALL)] : Array.from(el.querySelectorAll(ALL))
    for (const h of hits) if (!seen.has(h)) { seen.add(h); out.push(h) }
  }
  // Hide new things right away (this runs before the browser paints) so they never flash and then jump
  const hide = (list: Element[]) => list.forEach((e) => {
    const h = e as HTMLElement
    if (h.matches(COUNT) || h.matches(BAR)) return
    if (!h.closest('[data-reveal]')) h.style.opacity = '0'
  })

  const found: Element[] = []
  collect(root, found)
  hide(found); play(found)

  const mo = new MutationObserver((records) => {
    const list: Element[] = []
    for (const r of records) r.addedNodes.forEach((n) => collect(n, list))
    if (!list.length) return
    hide(list); play(list)
  })
  mo.observe(root, { childList: true, subtree: true })
  return () => mo.disconnect()
}
