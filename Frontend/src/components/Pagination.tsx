import { Icon } from './Icon'

// 1 2 3 … 212  — shows the first few pages, the current one with its neighbours, and the last page
function pageList(page: number, pages: number): (number | '…')[] {
  if (pages <= 6) return Array.from({ length: pages }, (_, i) => i + 1)
  const set = new Set([1, 2, 3, page - 1, page, page + 1, pages])
  const nums = [...set].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b)
  const out: (number | '…')[] = []
  nums.forEach((n, i) => {
    if (i && n - nums[i - 1] > 1) out.push('…')
    out.push(n)
  })
  return out
}

export default function Pagination({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null
  return (
    <nav className="pager" aria-label="Pages">
      <button className="pg arrow prev" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Previous page"><Icon name="chev" size={14} /></button>
      {pageList(page, pages).map((n, i) =>
        n === '…' ? (
          <span key={`g${i}`} className="gap" aria-hidden="true">…</span>
        ) : (
          <button key={n} className="pg" aria-current={n === page ? 'page' : undefined} aria-label={`Page ${n}`} onClick={() => onPage(n)}>{n}</button>
        ),
      )}
      <button className="pg arrow next" onClick={() => onPage(page + 1)} disabled={page >= pages} aria-label="Next page"><Icon name="chev" size={14} /></button>
    </nav>
  )
}
