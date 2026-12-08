// Small helpers for the Pharmacy page
export const rs = (n: number) => 'Rs. ' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
// whole rupees show without decimals (Rs. 83,000); anything else keeps 2 decimals
export const rsShort = (n: number) => (Number.isInteger(n) ? 'Rs. ' + n.toLocaleString('en-US') : rs(n))
export const num = (n: number) => n.toLocaleString('en-US')

// "2028-08" -> "08/2028"
export const showExpiry = (ym: string) => { const [y, m] = ym.split('-'); return `${m}/${y}` }

// "08/2028" typed by the user -> "2028-08" (or null when it isn't a real month)
export function readExpiry(text: string): string | null {
  const m = /^(0?[1-9]|1[0-2])\s*\/\s*(\d{4})$/.exec(text.trim())
  if (!m) return null
  const y = Number(m[2])
  if (y < 2000 || y > 2100) return null
  return `${y}-${m[1].padStart(2, '0')}`
}

// Has the whole month already ended?
export const monthPassed = (ym: string) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m, 1).getTime() <= Date.now()
}

// "" or whole number text -> number (null if it is not a whole number)
export const wholeNum = (t: string): number | null => (/^\d{1,9}$/.test(t.trim()) ? Number(t.trim()) : null)

export const CAT_COLOR: Record<string, { tile: string; text: string }> = {
  Analgesic: { tile: 'linear-gradient(135deg, #1fb5f0, #3b6ff0)', text: '#19b5e8' },
  Antibiotic: { tile: 'linear-gradient(135deg, #ffb020, #ff8a1f)', text: '#ffa726' },
  Cardiovascular: { tile: 'linear-gradient(135deg, #19d3a5, #17a97b)', text: '#2ee59d' },
  Antidiabetic: { tile: 'linear-gradient(135deg, #a78bfa, #7c5cf0)', text: '#b9a8ff' },
  Antihistamine: { tile: 'linear-gradient(135deg, #f472b6, #db2777)', text: '#f9a8d4' },
  Gastrointestinal: { tile: 'linear-gradient(135deg, #facc15, #eab308)', text: '#fde047' },
  Respiratory: { tile: 'linear-gradient(135deg, #38bdf8, #0ea5e9)', text: '#7dd3fc' },
  Vitamin: { tile: 'linear-gradient(135deg, #fb923c, #f97316)', text: '#fdba74' },
  Other: { tile: 'linear-gradient(135deg, #64748b, #475569)', text: '#b7cde2' },
}
export const catColor = (c: string) => CAT_COLOR[c] ?? CAT_COLOR.Other
