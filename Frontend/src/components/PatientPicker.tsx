import { useEffect, useId, useRef, useState } from 'react'
import { api } from '../api'
import type { Patient } from '../api'
import { Icon } from './Icon'
import { initials } from '../lib/format'

export type PickedPatient = Pick<Patient, 'id' | 'name' | 'patient_code'>

type Props = { value: PickedPatient | null; onChange: (p: PickedPatient | null) => void; invalid?: boolean; errorId?: string; autoFocus?: boolean }

// Search box that suggests patients as you type (name, phone or ID)
export default function PatientPicker({ value, onChange, invalid, errorId, autoFocus }: Props) {
  const id = useId()
  const [text, setText] = useState('')
  const [options, setOptions] = useState<Patient[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (value) return
    let stale = false
    setState('loading')
    const t = window.setTimeout(() => {
      api.listPatients({ q: text, department: '', blood: '', type: '', page: 1 }).then(
        (r) => { if (!stale) { setOptions(r.items); setActive(0); setState('idle') } },
        () => { if (!stale) setState('error') },
      )
    }, text ? 200 : 0)
    return () => { stale = true; window.clearTimeout(t) }
  }, [text, value])

  function choose(p: Patient) {
    onChange({ id: p.id, name: p.name, patient_code: p.patient_code })
    setOpen(false)
    setText('')
  }

  if (value) {
    return (
      <div className="picked">
        <span className="ava g0">{initials(value.name)}</span>
        <b>{value.name} <small>(#{value.patient_code})</small></b>
        <button type="button" className="lnk" onClick={() => { onChange(null); window.setTimeout(() => input.current?.focus(), 0) }}>Change</button>
      </div>
    )
  }

  const listId = `${id}-list`
  return (
    <div className="combo">
      <span className="inp">
        <Icon name="search" size={16} />
        <input ref={input} role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" autoComplete="off"
          aria-activedescendant={open && options[active] ? `${id}-o${active}` : undefined}
          aria-label="Patient name" aria-invalid={invalid} aria-describedby={errorId}
          autoFocus={autoFocus} value={text} placeholder="Search by name, phone or ID…"
          onChange={(e) => { setText(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, options.length - 1)) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
            else if (e.key === 'Enter' && open && options[active]) { e.preventDefault(); choose(options[active]) }
            else if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false) }
          }} />
      </span>
      {open && (
        <ul className="combo-list" id={listId} role="listbox" aria-label="Matching patients">
          {state === 'error' && <li className="combo-msg" role="presentation">Couldn’t search patients. Is the server running?</li>}
          {state !== 'error' && options.length === 0 && <li className="combo-msg" role="presentation">{state === 'loading' ? 'Searching…' : 'No patients found.'}</li>}
          {options.map((p, i) => (
            <li key={p.id} id={`${id}-o${i}`} role="option" aria-selected={i === active} className={i === active ? 'on' : ''}
              onMouseDown={(e) => { e.preventDefault(); choose(p) }} onMouseEnter={() => setActive(i)}>
              <span className="ava g0">{initials(p.name)}</span>
              <span>{p.name}<small>#{p.patient_code}{p.phone ? ` · ${p.phone}` : ''}</small></span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
