import type { Medicine } from '../../api'
import { num, rs, showExpiry } from '../../lib/pharmacy'

// "● 1,200 units" / "● 14 units (Low)" / "● Expired"
export function StockPill({ m }: { m: Medicine }) {
  const kind = m.expired && m.stock > 0 ? 'bad' : m.low ? 'bad' : 'ok'
  return <span className={`ph-pill ${kind}`}><i />{num(m.stock)} units{m.low ? ' (Low)' : ''}</span>
}

// The card at the top of the Restock / Reorder / Dispose windows
export function MedHead({ m, sub, tone, pill }: { m: Medicine; sub?: string; tone?: 'bad'; pill?: React.ReactNode }) {
  return (
    <div className={`thead ${tone ?? ''}`}>
      <div>
        <b>{m.name} {m.strength}</b>
        <small>{sub ?? `${m.category} · unit price ${rs(m.unit_price)}`}</small>
      </div>
      {pill ?? <StockPill m={m} />}
    </div>
  )
}

export const expiredSub = (m: Medicine) => `Expired ${showExpiry(m.expiry)} · ${num(m.stock)} units in stock`
