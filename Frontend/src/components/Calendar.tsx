import { useEffect, useRef } from 'react'
import type { KeyboardEvent } from 'react'
import { Icon } from './Icon'
import { longDate, monthName } from '../lib/appointments'
import type { CalendarDay } from '../api'

const WEEK = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
const addDays = (s: string, n: number) => {
  const [y, m, d] = s.split('-').map(Number)
  return iso(new Date(Date.UTC(y, m - 1, d + n)))
}
// 1 dot = quiet (1-4 visits), 2 = busy (5-9), 3 = very busy (10+)
const dotsFor = (n: number) => (n <= 0 ? 0 : n < 5 ? 1 : n < 10 ? 2 : 3)

type Props = {
  year: number
  month: number // 1-12
  selected: string
  today: string
  days: CalendarDay[]
  onSelect: (iso: string) => void
  onMonth: (delta: number) => void
}

export default function Calendar({ year, month, selected, today, days, onSelect, onMonth }: Props) {
  const grid = useRef<HTMLDivElement>(null)
  const refocus = useRef(false)
  const counts = new Map(days.map((d) => [d.date, d.count]))

  // 6 weeks at most, starting on Sunday; days from the neighbouring months are greyed
  const first = new Date(Date.UTC(year, month - 1, 1))
  const start = addDays(iso(first), -first.getUTCDay())
  const total = Math.ceil((first.getUTCDay() + new Date(Date.UTC(year, month, 0)).getUTCDate()) / 7) * 7
  const cells = Array.from({ length: total }, (_, i) => addDays(start, i))
  const monthKey = `${year}-${pad(month)}`
  // the one day a keyboard user can Tab to
  const tabDay = selected.startsWith(monthKey) ? selected : `${monthKey}-01`

  useEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    grid.current?.querySelector<HTMLButtonElement>(`[data-date="${selected}"]`)?.focus()
  }, [selected])

  function onKey(e: KeyboardEvent<HTMLButtonElement>, d: string) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    if (step === undefined) return
    e.preventDefault()
    refocus.current = true
    onSelect(addDays(d, step))
  }

  return (
    <div className="cal">
      <div className="cal-h">
        <h2 id="cal-title" aria-live="polite">{monthName(month)} {year}</h2>
        <div className="cal-nav">
          <button onClick={() => onMonth(-1)} aria-label="Previous month"><Icon name="chev" size={14} /></button>
          <button onClick={() => onMonth(1)} aria-label="Next month"><Icon name="chev" size={14} /></button>
        </div>
      </div>
      <div className="cal-g" ref={grid} role="grid" aria-labelledby="cal-title">
        <div className="cal-w" role="row">{WEEK.map((w) => <span key={w} role="columnheader">{w}</span>)}</div>
        <div className="cal-d">
          {cells.map((d) => {
            const inMonth = d.startsWith(monthKey)
            const n = inMonth ? counts.get(d) ?? 0 : 0
            const dots = dotsFor(n)
            return (
              <button key={d} data-date={d} role="gridcell" tabIndex={d === tabDay ? 0 : -1}
                className={`${inMonth ? '' : 'out'} ${d === today ? 'today' : ''}`}
                aria-pressed={d === selected}
                aria-label={`${longDate(d)}${n ? `, ${n} ${n === 1 ? 'appointment' : 'appointments'}` : ''}`}
                onClick={() => onSelect(d)} onKeyDown={(e) => onKey(e, d)}>
                {Number(d.slice(8))}
                <span className="dots" aria-hidden="true">{Array.from({ length: dots }, (_, i) => <i key={i} />)}</span>
              </button>
            )
          })}
        </div>
      </div>
      <p className="cal-k">Dots show how busy a day is: 1 quiet, 2 busy, 3 very busy.</p>
    </div>
  )
}
