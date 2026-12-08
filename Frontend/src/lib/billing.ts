import type { ChargeKind, Invoice } from '../api'

export const KIND_LABEL: Record<ChargeKind, string> = { consultation: 'Consultation', laboratory: 'Laboratory', pharmacy: 'Pharmacy', admission: 'Admission' }
export const KIND_ORDER: ChargeKind[] = ['consultation', 'laboratory', 'pharmacy', 'admission']
export const KIND_HELP: Record<ChargeKind, string> = { consultation: 'From the appointment', laboratory: 'From lab tests', pharmacy: 'From dispensed medicines', admission: 'From admission days' }

// "Consultation + Pharmacy"
export const servicesText = (inv: Invoice) => inv.items.map((i) => KIND_LABEL[i.kind]).join(' + ')

// "Complete Blood Count (CBC)" -> "CBC Lab Test"; two tests -> "CBC Lab Test +1"
export function labShort(detail: string): string {
  const names = detail.split(', ').filter(Boolean)
  if (!names.length) return 'Lab Test'
  const m = /\(([^)]+)\)$/.exec(names[0])
  return `${m ? m[1] : names[0]} Lab Test${names.length > 1 ? ` +${names.length - 1}` : ''}`
}

// Small tags on the invoice card: lab shows the test name, like the design
export const tags = (inv: Invoice): string[] => inv.items.map((i) => (i.kind === 'laboratory' ? labShort(i.detail) : KIND_LABEL[i.kind]))

export const methodLabel = (m: string) => (m === 'card' ? 'Card' : 'Cash')
