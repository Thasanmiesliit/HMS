import { useAccess } from '../lib/access'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import SearchChip from '../components/SearchChip'
import { api } from '../api'
import type { Medicine, PharmacyPage } from '../api'
import { Icon } from '../components/Icon'
import Pagination from '../components/Pagination'
import AddMedicineModal from '../components/pharmacy/AddMedicineModal'
import RestockModal from '../components/pharmacy/RestockModal'
import OrderModal from '../components/pharmacy/OrderModal'
import DisposeModal from '../components/pharmacy/DisposeModal'
import PrescriptionModal from '../components/pharmacy/PrescriptionModal'
import { StockPill } from '../components/pharmacy/MedBits'
import { catColor, num, rs, showExpiry } from '../lib/pharmacy'

type Modal = { kind: 'add' | 'rx' } | { kind: 'restock' | 'order' | 'dispose'; med: Medicine } | null

export default function Pharmacy() {
  const canEdit = useAccess().change('pharmacy')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<PharmacyPage | null>(null)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  const [params, setParams] = useSearchParams()   // ?q=Amoxicillin comes from the top-bar search
  const q = params.get('q') ?? ''
  const [modal, setModal] = useState<Modal>(null)
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  const showToast = useCallback((text: string, bad?: boolean) => {
    setToast({ text, bad })
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3600)
  }, [])
  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  useEffect(() => {
    let stale = false
    api.listPharmacy({ category, page, q }).then(
      (r) => {
        if (stale) return
        setData(r); setError('')
        if (r.page !== page) setPage(r.page)
        // the chosen category may have disappeared (everything in it was removed)
        if (category && !r.categories.includes(category)) { setCategory(''); setPage(1) }
      },
      (e) => { if (!stale) setError(e instanceof Error ? e.message : 'Something went wrong.') },
    )
    return () => { stale = true }
  }, [category, page, tick, q])

  const done = (text: string) => { setModal(null); showToast(text); setTick((t) => t + 1) }
  const s = data?.stats
  const att = data?.attention
  const pickCat = (c: string) => { setCategory(c); setPage(1) }

  const breakdown = s ? (s.breakdown.length > 4 ? s.breakdown.slice(0, 4).map(num).join(' + ') + ' + …' : s.breakdown.map(num).join(' + ')) : ''

  function attentionText(m: Medicine) {
    const parts: string[] = []
    if (m.low) parts.push(`Only ${num(m.stock)} unit${m.stock === 1 ? '' : 's'} left`)
    if (m.expired && m.stock > 0) parts.push(`the listed expiry date (${showExpiry(m.expiry)}) has passed`)
    return parts.length === 2 ? `${parts[0]}, and ${parts[1]}.` : parts[0] + '.'
  }

  return (
    <>
      <section className="pbanner tall">
        <svg className="beat" viewBox="0 0 560 120" preserveAspectRatio="none" aria-hidden="true">
          <path pathLength="1" d="M0 78 H330 l12 -9 l12 9 H410 l14 8 l16 -72 l18 100 l14 -36 H520 l10 -10 l12 10 H560" />
        </svg>
        <div className="dtxt">
          <div className="eyebrow">Pharmacy · Main store</div>
          <h1>Pharmacy Inventory &amp; Stock</h1>
          <div className="dchips">
            <span className="dchip"><i style={{ background: '#38bdf8' }} />{s?.medicines ?? 0} medicine{s?.medicines === 1 ? '' : 's'}</span>
            <span className="dchip"><i style={{ background: '#fb7185' }} />{s?.low ?? 0} low stock</span>
            {!!s?.expired && <span className="dchip"><i style={{ background: '#ffd02f' }} />{s.expired} expired</span>}
          </div>
        </div>
        {canEdit && <div className="ph-btns">
          <button className="btn line pbtn" onClick={() => setModal({ kind: 'rx' })}><Icon name="file" />Process Prescription</button>
          <button className="btn primary pbtn" onClick={() => setModal({ kind: 'add' })}><Icon name="plus" />Add New Medicine</button>
        </div>}
      </section>

      {error && !data && (
        <div className="empty err" role="alert" style={{ marginTop: 20 }}><b>Couldn’t load the pharmacy</b>{error} <button className="lnk" onClick={() => setTick((t) => t + 1)}>Try again</button></div>
      )}

      {data && s && (
        <>
          <section className="ph-stats" aria-label="Inventory summary">
            <div className="ph-stat"><span>Medicines</span><strong>{num(s.medicines)}</strong><small>in the inventory</small></div>
            <div className="ph-stat"><span>Total units</span><strong>{num(s.total_units)}</strong><small>{breakdown || 'no stock yet'}</small></div>
            <div className="ph-stat"><span>Stock value</span><strong>{rs(s.stock_value)}</strong><small>units × unit price</small></div>
            <div className="ph-stat"><span>Low stock</span><strong className={s.low ? 'bad' : ''}>{s.low}</strong><small>{s.low ? 'needs reorder' : 'all stocked'}</small></div>
          </section>

          {att && (
            <section className="ph-alert" role="alert">
              <span className="ph-aico"><Icon name="warn" size={22} /></span>
              <div className="ph-atxt">
                <b>{att.medicine.name} {att.medicine.strength} needs attention</b>
                <p>{attentionText(att.medicine)}{att.more > 0 && ` ${att.more} more need${att.more === 1 ? 's' : ''} attention below.`}{att.medicine.on_order > 0 && ` ${num(att.medicine.on_order)} units are on order.`}</p>
              </div>
              {canEdit && <div className="ph-abtn">
                {att.medicine.stock > 0 && <button className="btn danger" onClick={() => setModal({ kind: 'dispose', med: att.medicine })}>Dispose</button>}
                <button className="btn rose" onClick={() => setModal({ kind: 'order', med: att.medicine })}>Urgent Reorder</button>
              </div>}
            </section>
          )}

          <SearchChip q={q} onClear={() => { setParams({}, { replace: true }); setPage(1) }} />
          <div className="ph-cats" role="group" aria-label="Filter by category">
            <button className="dept" aria-pressed={category === ''} onClick={() => pickCat('')}>All categories</button>
            {data.categories.map((c) => <button key={c} className="dept" aria-pressed={category === c} onClick={() => pickCat(c)}>{c}</button>)}
          </div>

          {data.items.length === 0 ? (
            <div className="empty" style={{ marginTop: 20 }}><b>{s.medicines === 0 ? 'No medicines yet' : 'No medicines in this category'}</b>
              {s.medicines === 0 ? 'Use “Add New Medicine” to start tracking stock.' : 'Pick another category.'}
            </div>
          ) : (
            <div className="ph-grid">
              {data.items.map((m) => {
                const c = catColor(m.category)
                const bad = m.low || (m.expired && m.stock > 0)
                const pct = s.max_stock ? Math.max((m.stock / s.max_stock) * 100, m.stock > 0 ? 1.5 : 0) : 0
                return (
                  <article key={m.id} className={`ph-card ${bad ? 'bad' : ''}`} aria-label={`${m.name} ${m.strength}`}>
                    <header>
                      <span className="ph-ico" style={{ background: c.tile }}><Icon name="pill" size={22} /></span>
                      <div><h3>{m.name} {m.strength}</h3><span className="ph-cat" style={{ color: c.text }}>{m.category}</span></div>
                    </header>
                    <div className="ph-level"><span>Stock level</span><StockPill m={m} /></div>
                    <div className="ph-bar" role="img" aria-label={`${num(m.stock)} units, ${Math.round(pct)}% of the largest stock`}>
                      <i className={bad ? 'bad' : ''} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="ph-facts">
                      <div className={m.expired ? 'bad' : ''}><small>Expiry date</small><b>{showExpiry(m.expiry)}{m.expired && <em>Expired</em>}</b></div>
                      <div><small>Unit price</small><b>{rs(m.unit_price)}</b></div>
                    </div>
                    {m.on_order > 0 && <p className="ph-onorder"><Icon name="send" size={14} />{num(m.on_order)} units on order</p>}
                    {canEdit && <div className="ph-acts">
                      {bad ? (
                        <>
                          <button className="btn rose" onClick={() => setModal({ kind: 'order', med: m })}>Urgent Reorder</button>
                          {m.stock > 0 && <button className="btn danger" onClick={() => setModal({ kind: 'dispose', med: m })}>Dispose</button>}
                          <button className="btn line ph-wide" onClick={() => setModal({ kind: 'restock', med: m })}>Restock</button>
                        </>
                      ) : (
                        <button className="btn line ph-wide" onClick={() => setModal({ kind: 'restock', med: m })}>Restock</button>
                      )}
                    </div>}
                  </article>
                )
              })}
            </div>
          )}

          <div className="afoot">
            <p className="meta">{s.max_name && s.max_stock > 0 ? `Stock bars compare each medicine with the highest-stocked one (${s.max_name}, ${num(s.max_stock)} units).` : 'Stock bars compare each medicine with the highest-stocked one.'}</p>
            {data.pages > 1 && <Pagination page={data.page} pages={data.pages} onPage={setPage} />}
          </div>
        </>
      )}

      {modal?.kind === 'add' && data && (
        <AddMedicineModal categories={data.all_categories} onClose={() => setModal(null)} onSaved={(m) => done(`${m.name} ${m.strength} added to the inventory`)} />
      )}
      {modal?.kind === 'restock' && (
        <RestockModal medicine={modal.med} onClose={() => setModal(null)} onSaved={(m) => done(`${m.name} ${m.strength} restocked · now ${num(m.stock)} units`)} />
      )}
      {modal?.kind === 'order' && (
        <OrderModal medicine={modal.med} onClose={() => setModal(null)} onSaved={(m, q, sup) => done(`Order sent: ${num(q)} × ${m.name} ${m.strength} from ${sup}`)} />
      )}
      {modal?.kind === 'dispose' && data && (
        <DisposeModal medicine={modal.med} reasons={data.reasons} onClose={() => setModal(null)} onSaved={(m, u) => done(`${num(u)} units of ${m.name} ${m.strength} disposed`)} />
      )}
      {modal?.kind === 'rx' && <PrescriptionModal onClose={() => setModal(null)} onSaved={done} />}

      {toast && <div className={`toast ${toast.bad ? 'bad' : ''}`} role="status">{!toast.bad && <Icon name="check" />}{toast.text}</div>}
    </>
  )
}
