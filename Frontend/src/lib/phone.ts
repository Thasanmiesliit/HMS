// Sri Lankan phone numbers - keep in step with Backend/lib/phone.js.
// Accepts 077 123 4567, 0771234567, +94 77 123 4567, 94771234567 and landlines like 011 234 5678.
// Returns the tidy "+94 77 123 4567" text, or null when the number is not valid.
export const PHONE_MESSAGE = 'Enter a Sri Lankan phone number, like 077 123 4567 or +94 77 123 4567'

export function normalizePhone(raw: string): string | null {
  if (!/^[0-9+()\-.\s]{7,25}$/.test(raw)) return null
  let d = raw.replace(/[\s().-]/g, '')
  if (d.startsWith('+')) { if (!d.startsWith('+94')) return null; d = d.slice(3) }
  else if (d.startsWith('0094')) d = d.slice(4)
  else if (d.startsWith('94') && d.length === 11) d = d.slice(2)
  else if (d.startsWith('0')) d = d.slice(1)
  else return null
  if (d.startsWith('0')) d = d.slice(1)
  if (!/^\d{9}$/.test(d)) return null
  if (!(/^7[0124-8]\d{7}$/.test(d) || /^[1-689]\d{8}$/.test(d))) return null
  return `+94 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}`
}
