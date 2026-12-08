// The 10 departments from the Figma design, plus a colour pair for each one.
// "label" colours the department text, "from/to" colour the doctor's avatar.
export const DEPARTMENTS = [
  'Cardiology', 'Neurology', 'Pediatrics', 'Internal Medicine', 'Respiratory Medicine',
  'Gastroenterology', 'Endocrinology', 'Nephrology', 'Dermatology', 'Psychiatry',
]

type Accent = { label: string; from: string; to: string }

const ACCENTS: Record<string, Accent> = {
  // These three come straight from the Figma frame
  Cardiology: { label: '#19c9ff', from: '#09b1cc', to: '#3482ef' },
  Neurology: { label: '#0fe3d3', from: '#29d39c', to: '#0fb8ad' },
  Pediatrics: { label: '#ffcc06', from: '#ff9827', to: '#ffbe23' },
  // The rest are extensions in the same style (Figma only shows three departments)
  'Internal Medicine': { label: '#b8a4ff', from: '#8b7bf0', to: '#b8a4ff' },
  'Respiratory Medicine': { label: '#7ee0ff', from: '#38bdf8', to: '#7ee0ff' },
  Gastroenterology: { label: '#ff9f6b', from: '#f97316', to: '#fdba74' },
  Endocrinology: { label: '#ff8fb8', from: '#ec4899', to: '#f9a8d4' },
  Nephrology: { label: '#8ab4ff', from: '#4f7cf0', to: '#8ab4ff' },
  Dermatology: { label: '#f5b7d0', from: '#f08bb0', to: '#f5c2d6' },
  Psychiatry: { label: '#d7a8ff', from: '#a45cf0', to: '#d7a8ff' },
}

export const accentFor = (dept: string): Accent => ACCENTS[dept] ?? { label: '#9bb2cc', from: '#6a82a2', to: '#9bb2cc' }

// Wards a patient can be admitted to: the three special wards from the Dashboard plus every department
export const WARDS = ['ICU', 'Emergency', 'Maternity', ...DEPARTMENTS]
