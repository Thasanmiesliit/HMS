import { Icon } from './Icon'

// Shown on a page that was opened from the top-bar search: "Showing results for X  [Clear]"
export default function SearchChip({ q, onClear }: { q: string; onClear: () => void }) {
  if (!q) return null
  return (
    <div className="qchip" role="status">
      <Icon name="search" size={14} />
      <span>Showing results for <b>“{q}”</b></span>
      <button type="button" onClick={onClear} aria-label="Clear search">Clear</button>
    </div>
  )
}
