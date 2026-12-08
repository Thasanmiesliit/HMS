import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import SearchChip from '../components/SearchChip'
import { api } from '../api'
import type { BillingPage, Invoice } from '../api'
import { Icon } from '../components/Icon'
import Pagination from '../components/Pagination'
import GenerateBillModal from '../components/billing/GenerateBillModal'
import ReceivePaymentModal from '../components/billing/ReceivePaymentModal'
import ReceiptModal from '../components/billing/ReceiptModal'
import { initials } from '../lib/format'
import { rsShort as rs } from '../lib/pharmacy'
import { tags } from '../lib/billing'

type Filter = '' | 'paid' | 'pending'
type Modal = { kind: 'generate' } | { kind: 'pay' | 'receipt'; inv: Invoice } | null

export default function Billing() {
  const [filter, setFilter] = useState<Filter>('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<BillingPage | null>(null)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  const [params, setParams] = useSearchParams()   // ?q=INV-12 comes from the top-bar search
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
    api.listInvoices({ status: filter, page, q }).then(
      (r) => { if (!stale) { setData(r); setError(''); if (r.page !== page) setPage(r.page) } },
      (e) => { if (!stale) setError(e instanceof Error ? e.message : 'Something went wrong.') },
    )
    return () => { stale = true }
  }, [filter, page, tick, q])

  const s = data?.stats
  const pick = (f: Filter) => { setFilter(f); setPage(1) }
  const refresh = () => setTick((t) => t + 1)

  return (
    <>
      <section className="pbanner tall">
        <svg className="beat" viewBox="0 0 560 120" preserveAspectRatio="none" aria-hidden="true">
          <path pathLength="1" d="M0 78 H330 l12 -9 l12 9 H410 l14 8 l16 -72 l18 100 l14 -36 H520 l10 -10 l12 10 H560" />
        </svg>
        <div className="dtxt">
          <div className="eyebrow">Finance · Invoice &amp; receipts</div>
          <h1>Billing &amp; Payments</h1>
          <div className="dchips">
            <span className="dchip"><i style={{ background: '#38bdf8' }} />{s?.count ?? 0} invoice{s?.count === 1 ? '' : 's'}</span>
            <span className="dchip"><i style={{ background: '#2ee59d' }} />{s?.paid_count ?? 0} paid</span>
            <span className="dchip"><i style={{ background: '#ffd02f' }} />{s?.pending_count ?? 0} pending</span>
          </div>
        </div>
        <button className="btn primary pbtn" onClick={() => setModal({ kind: 'generate' })}><Icon name="file" />Generate Bill</button>
      </section>

      {error && !data && (
        <div className="empty err" role="alert" style={{ marginTop: 20 }}><b>Couldn’t load billing</b>{error} <button className="lnk" onClick={refresh}>Try again</button></div>
      )}

      {data && s && (
        <>
          <section className="bl-stats" aria-label="Billing summary">
            <div className="ph-stat"><span>Total billed</span><strong>{rs(s.billed)}</strong><small>{rs(s.collected)} + {rs(s.outstanding)}</small></div>
            <div className="ph-stat"><span>Paid</span><strong>{rs(s.collected)}</strong><small>{s.paid_count} invoice{s.paid_count === 1 ? '' : 's'}{s.pending_count > 0 && s.collected > 0 && s.collected < s.billed ? ' (+ part payments)' : ''}</small></div>
            <div className="ph-stat"><span>Pending</span><strong>{rs(s.outstanding)}</strong><small>{s.pending_count} invoice{s.pending_count === 1 ? '' : 's'} waiting</small></div>
          </section>

          <section className="bl-collect" aria-label="Collected so far">
            <div><h2>Collected so far</h2><p>{rs(s.collected)} of {rs(s.billed)} ({s.percent}%)</p></div>
            <div className="bl-prog" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={s.percent} aria-label="Share of billed money collected"><i style={{ width: `${s.percent}%` }} /></div>
          </section>

          <SearchChip q={q} onClear={() => { setParams({}, { replace: true }); setPage(1) }} />
          <div className="bl-filters" role="group" aria-label="Filter invoices">
            <button className="dept" aria-pressed={filter === ''} onClick={() => pick('')}>All</button>
            <button className="dept" aria-pressed={filter === 'paid'} onClick={() => pick('paid')}>Paid {s.paid_count}</button>
            <button className="dept" aria-pressed={filter === 'pending'} onClick={() => pick('pending')}>Pending {s.pending_count}</button>
          </div>

          {data.items.length === 0 ? (
            <div className="empty" style={{ marginTop: 20 }}><b>{s.count === 0 ? 'No invoices yet' : `No ${filter} invoices`}</b>
              {s.count === 0 ? 'Use “Generate Bill” to bill a patient for finished appointments, lab tests, medicines and stays.' : 'Pick another filter.'}</div>
          ) : (
            <div className="bl-grid">
              {data.items.map((inv) => (
                <article key={inv.id} className="bl-card" aria-label={`Invoice ${inv.code}`}>
                  <header>
                    <h3>#{inv.code}</h3>
                    {inv.status === 'paid'
                      ? <span className="bl-pill paid"><i />Paid</span>
                      : <span className="bl-pill pending"><i />Pending Payment</span>}
                  </header>
                  <div className="bl-patient">
                    <span className={`ava g${inv.patient_id % 3}`}>{initials(inv.patient_name)}</span>
                    <div><b>{inv.patient_name}</b><small>PATIENT</small></div>
                  </div>
                  <p className="bl-svc">Services</p>
                  <ul className="bl-tags">{tags(inv).map((t, i) => <li key={i}>{t}</li>)}</ul>
                  <div className="bl-foot">
                    <div>
                      <small>TOTAL AMOUNT</small>
                      <strong>{rs(inv.total)}</strong>
                      {inv.status === 'pending' && inv.paid > 0 && <em>{rs(inv.paid)} paid · {rs(inv.balance)} due</em>}
                    </div>
                    <div className="bl-btns">
                      {inv.status === 'pending' && <button className="btn primary" onClick={() => setModal({ kind: 'pay', inv })} aria-label={`Receive payment for ${inv.code}`}><Icon name="check" size={16} />Receive Payment</button>}
                      {inv.payments.length > 0 && <button className={`btn ${inv.status === 'paid' ? 'primary' : 'line'}`} onClick={() => setModal({ kind: 'receipt', inv })} aria-label={`View receipt for ${inv.code}`}><Icon name="receipt" size={16} />{inv.status === 'paid' ? 'View Receipt' : 'Receipt'}</button>}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
          {data.pages > 1 && <div className="afoot"><p className="meta">Showing {data.items.length} of {data.total} invoices</p><Pagination page={data.page} pages={data.pages} onPage={setPage} /></div>}
        </>
      )}

      {modal?.kind === 'generate' && (
        <GenerateBillModal onClose={() => setModal(null)} onSaved={(inv) => { setModal(null); showToast(`${inv.code} created for ${inv.patient_name} · ${rs(inv.total)}`); refresh() }} />
      )}
      {modal?.kind === 'pay' && (
        <ReceivePaymentModal invoice={modal.inv} onClose={() => setModal(null)}
          onSaved={(inv) => { setModal(null); showToast(inv.status === 'paid' ? `${inv.code} paid in full` : `Payment recorded · ${rs(inv.balance)} still due on ${inv.code}`); refresh() }} />
      )}
      {modal?.kind === 'receipt' && <ReceiptModal invoice={modal.inv} onClose={() => setModal(null)} />}

      {toast && <div className={`toast ${toast.bad ? 'bad' : ''}`} role="status">{!toast.bad && <Icon name="check" />}{toast.text}</div>}
    </>
  )
}
