import { useEffect, useState } from 'react'
import Modal from './Modal'
import { Icon } from './Icon'
import type { IconName } from './Icon'
import { api } from '../api'
import type { HistoryItem, HistoryKind, Patient, PatientHistory } from '../api'
import { APPT_LABEL, clock12, dayParts, shortDate } from '../lib/format'

const FILTERS: { key: 'all' | HistoryKind; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'visit', label: 'Visits' },
  { key: 'stay', label: 'Stays' },
  { key: 'lab', label: 'Lab' },
  { key: 'test', label: 'Tests' },
  { key: 'doc', label: 'Docs' },
  { key: 'treatment', label: 'Treatment' },
]
const ICON: Record<HistoryKind, { icon: IconName; cls: string }> = {
  upcoming: { icon: 'cal', cls: 'teal' },
  visit: { icon: 'user', cls: 'green' },
  stay: { icon: 'bed', cls: 'purple' },
  doc: { icon: 'file', cls: 'blue' },
  lab: { icon: 'flask', cls: 'orange' },
  test: { icon: 'flask', cls: 'blue' },
  treatment: { icon: 'pill', cls: 'green' },
}

export default function HistoryModal({ patient, onClose, initialFilter = 'all' }: { patient: Pick<Patient, 'id' | 'name' | 'patient_code'>; onClose: () => void; initialFilter?: 'all' | HistoryKind }) {
  const [data, setData] = useState<PatientHistory | null>(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<'all' | HistoryKind>(initialFilter)

  function load() {
    setError('')
    setData(null)
    api.patientHistory(patient.id).then(setData, (e) => setError(e instanceof Error ? e.message : 'Could not load history.'))
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [patient.id])

  const items = data?.items ?? []
  const count = (k: 'all' | HistoryKind) => (k === 'all' ? items.length : items.filter((i) => i.kind === k).length)
  const shown = items.filter((i) => filter === 'all' || i.kind === filter)
  const upcoming = shown.filter((i) => i.kind === 'upcoming')
  const past = shown.filter((i) => i.kind !== 'upcoming')

  const row = (i: HistoryItem) => {
    if (i.kind === 'treatment') {
      const { d, m } = dayParts(i.date)
      return (
        <li key={i.key} className="hrow trx">
          <div className="dbk"><strong>{d}</strong><span>{m}</span></div>
          <div className="hmain">
            <b>{i.title}</b>
            <small>{i.subtitle}</small>
            <p className="rx"><i>Rx</i>{i.detail || 'No prescription recorded'}</p>
          </div>
        </li>
      )
    }
    const { icon, cls } = ICON[i.kind]
    return (
      <li key={i.key} className="hrow">
        <span className={`hico ${cls}`}><Icon name={icon} size={18} /></span>
        <div className="hmain">
          <b>{i.kind === 'upcoming' && i.time ? `${i.title} · ${clock12(i.time)}` : i.title}</b>
          <small>{i.subtitle}</small>
        </div>
        <div className="hside">
          <span>{shortDate(i.date).toUpperCase()}</span>
          {i.kind === 'upcoming' && i.status && <em className={`apill ${i.status}`}>{APPT_LABEL[i.status] ?? i.status}</em>}
          {i.kind === 'doc' && i.doc_id && <a className="dl" href={api.documentUrl(i.doc_id)} aria-label={`Download ${i.title}`}>Download</a>}
        </div>
      </li>
    )
  }

  const lv = data?.last_visit
  return (
    <Modal title="Patient History" subtitle={`${patient.name} · ${patient.patient_code}`} icon={<Icon name="history" size={22} />}
      tint="linear-gradient(135deg,#34d399,#14b8a6)" onClose={onClose}>
      <div className="m-body">
        {error && (
          <div className="empty err" role="alert"><b>Couldn’t load history</b>{error} <button className="lnk" onClick={load}>Try again</button></div>
        )}
        {!error && !data && <div className="skel" aria-busy="true" aria-label="Loading history" />}
        {data && (
          <>
            {lv && (
              <div className="last">
                <div><small>Last visit</small><b>{lv.title} · {lv.subtitle}</b></div>
                <div className="daybox"><strong>{dayParts(lv.date).d}</strong><span>{dayParts(lv.date).m}</span></div>
              </div>
            )}
            <div className="hchips" role="group" aria-label="Filter history">
              {FILTERS.map((f) => (
                <button key={f.key} aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>{f.label} <em>{count(f.key)}</em></button>
              ))}
            </div>
            {shown.length === 0 && (
              <p className="empty" style={{ marginTop: 14 }}>
                <b>{items.length === 0 ? 'Nothing on record yet.' : 'Nothing in this filter.'}</b>
                {items.length === 0 && 'Appointments, hospital stays, lab tests, treatments and documents will show up here.'}
              </p>
            )}
            {upcoming.length > 0 && <><h3 className="hsec">Upcoming</h3><ul className="hlist">{upcoming.map(row)}</ul></>}
            {past.length > 0 && <><h3 className="hsec">Past records</h3><ul className="hlist">{past.map(row)}</ul></>}
          </>
        )}
        <div className="m-foot"><button className="btn ghost-b" onClick={onClose}>Close</button></div>
      </div>
    </Modal>
  )
}
