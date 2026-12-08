import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api'
import type { Patient, PatientHistory, PatientInput, PatientPage, PatientType } from '../api'
import { Icon } from '../components/Icon'
import PatientFormModal from '../components/PatientFormModal'
import HistoryModal from '../components/HistoryModal'
import AdmitModal from '../components/AdmitModal'
import DischargeModal from '../components/DischargeModal'
import UploadModal from '../components/UploadModal'
import Pagination from '../components/Pagination'
import { DEPARTMENTS } from '../lib/departments'
import { APPT_LABEL, BLOOD_GROUPS, bloodClass, dash, dayWord, initials, sexLabel, shortDate } from '../lib/format'

type Toast = { text: string; bad?: boolean }
type Dialog =
  | { kind: 'form'; patient: Patient | null }
  | { kind: 'history' | 'admit' | 'discharge' | 'upload'; patient: Patient }

const TYPE_LABEL: Record<PatientType, string> = { outpatient: 'Outpatient', inpatient: 'Inpatient' }
const TYPE_FILTERS: { value: '' | PatientType; label: string }[] = [
  { value: '', label: 'All types' },
  { value: 'outpatient', label: 'Outpatient' },
  { value: 'inpatient', label: 'Inpatient' },
]

const Beat = ({ cls }: { cls?: string }) => (
  <svg className={cls} viewBox="0 0 372 56" preserveAspectRatio="none" aria-hidden="true">
    <path pathLength="1" d="M0 32 H120 l8 -6 l8 6 H190 l8 4 l9 -26 l10 46 l8 -24 H270 l8 -6 l9 6 H372" />
  </svg>
)

export default function Patients() {
  // ----- what the person typed / picked -----
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [dept, setDept] = useState('')
  const [blood, setBlood] = useState('')
  const [type, setType] = useState<'' | PatientType>('')
  const [page, setPage] = useState(1)

  // ----- what the server sent back -----
  const [data, setData] = useState<PatientPage | null>(null)
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading')
  const [loadError, setLoadError] = useState('')
  const [refresh, setRefresh] = useState(0) // bump to reload the current page
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [history, setHistory] = useState<PatientHistory | null>(null)
  const [histKey, setHistKey] = useState(0)

  const [dialog, setDialog] = useState<Dialog | null>(null)
  // the Dashboard's "Register Patient" button opens this page with ?new=1
  const [params, setParams] = useSearchParams()
  // the top-bar search opens this page with ?open=ID: show that patient's row and select it
  useEffect(() => {
    const id = Number(params.get('open'))
    if (!params.has('open')) return
    setParams({}, { replace: true })
    if (Number.isInteger(id) && id > 0) api.getPatient(id).then((p) => { setQuery(p.patient_code); setDebounced(p.patient_code); setSelectedId(p.id) }, () => {})
  }, [params, setParams])
  useEffect(() => {
    if (params.get('new') === '1') { setDialog({ kind: 'form', patient: null }); setParams({}, { replace: true }) }
  }, [params, setParams])
  const [toast, setToast] = useState<Toast | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  function showToast(t: Toast) {
    setToast(t)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3400)
  }
  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  // wait a moment after typing before asking the server
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(query), 250)
    return () => window.clearTimeout(t)
  }, [query])
  useEffect(() => setPage(1), [debounced])

  // ----- load the list whenever a filter, the page or the refresh counter changes -----
  useEffect(() => {
    let stale = false
    api.listPatients({ q: debounced, department: dept, blood, type, page }).then(
      (res) => {
        if (stale) return
        setData(res)
        setStatus('ready')
        if (res.page !== page) setPage(res.page) // asked for a page that doesn't exist (e.g. after filtering)
      },
      (err) => {
        if (stale) return
        setLoadError(err instanceof Error ? err.message : 'Failed to load patients.')
        setStatus('error')
      },
    )
    return () => { stale = true }
  }, [debounced, dept, blood, type, page, refresh])

  const items = data?.items ?? []
  const selected = items.find((p) => p.id === selectedId) ?? items[0] ?? null
  const selId = selected?.id ?? null

  // ----- load the history strip for the chosen patient -----
  useEffect(() => {
    if (selId === null) { setHistory(null); return }
    let stale = false
    api.patientHistory(selId).then((h) => !stale && setHistory(h), () => !stale && setHistory(null))
    return () => { stale = true }
  }, [selId, histKey])

  const filtering = !!(query.trim() || dept || blood || type)
  const reload = useCallback(() => { setRefresh((n) => n + 1); setHistKey((n) => n + 1) }, [])

  function resetFilters() {
    setQuery(''); setDebounced(''); setDept(''); setBlood(''); setType(''); setPage(1)
  }
  const pick = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1) }

  // ----- actions -----
  async function save(input: PatientInput) {
    const editing = dialog?.kind === 'form' ? dialog.patient : null
    const saved = editing ? await api.updatePatient(editing.id, input) : await api.createPatient(input)
    setDialog(null)
    setSelectedId(saved.id)
    if (!editing) { // new patients get the next number, so jump to the last page where they are
      setQuery(''); setDebounced(''); setDept(''); setBlood(''); setType(''); setPage(Number.MAX_SAFE_INTEGER)
    }
    reload()
    showToast({ text: editing ? `Saved changes to ${saved.name}` : `${saved.name} registered as ${saved.patient_code}` })
  }
  async function admit(p: Patient, v: { ward: string; bed: string; date: string }) {
    await api.admitPatient(p.id, v)
    setDialog(null); reload()
    showToast({ text: `${p.name} admitted to ${v.ward}, bed ${v.bed}` })
  }
  async function discharge(p: Patient, date: string) {
    await api.dischargePatient(p.id, date)
    setDialog(null); reload()
    showToast({ text: `${p.name} discharged` })
  }
  async function upload(p: Patient, form: FormData) {
    await api.uploadDocument(p.id, form)
    setDialog(null); reload()
    showToast({ text: `Document added to ${p.name}’s record` })
  }

  const open = (kind: 'history' | 'admit' | 'discharge' | 'upload', patient: Patient) => setDialog({ kind, patient })

  // the three most recent things that already happened
  const recent = (history?.items ?? []).filter((i) => i.kind !== 'upcoming').slice(0, 3)

  return (
    <>
      <section className="pbanner">
        <svg className="beat" viewBox="0 0 560 120" preserveAspectRatio="none" aria-hidden="true">
          <path pathLength="1" d="M0 78 H330 l12 -9 l12 9 H410 l14 8 l16 -72 l18 100 l14 -36 H520 l10 -10 l12 10 H560" />
        </svg>
        <div className="dtxt">
          <div className="eyebrow">Patient records · Hospital overview</div>
          <h1>Patient Management</h1>
          <div className="dchips">
            <span className="dchip"><i style={{ background: '#11d8cc' }} />{data ? `${data.registered.toLocaleString()} ${data.registered === 1 ? 'patient' : 'patients'} on record` : 'Loading records…'}</span>
            <span className="dchip"><i style={{ background: '#2ee59d' }} />{data ? `${data.new_this_month.toLocaleString()} new this month` : '— new this month'}</span>
            <span className="dchip"><i style={{ background: '#38bdf8' }} />Live search</span>
          </div>
        </div>
        <button className="btn primary pbtn" onClick={() => setDialog({ kind: 'form', patient: null })}><Icon name="userplus" />Add New Patient</button>
      </section>

      <section className="ptools" aria-label="Search and filters">
        <div className="prow">
          <label className="pfield">
            <Icon name="search" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off"
              placeholder="Search by name, phone, or ID..." aria-label="Search by name, phone, or ID" />
          </label>
          <span className="psel">
            <select value={dept} onChange={(e) => pick(setDept)(e.target.value)} aria-label="Department">
              <option value="">All Departments</option>
              {[...new Set([...DEPARTMENTS, ...(data?.departments ?? [])])].map((d) => <option key={d}>{d}</option>)}
            </select>
            <Icon name="chev" size={16} />
          </span>
          <div className="seg wide" role="group" aria-label="Patient type">
            {TYPE_FILTERS.map((t) => (
              <button key={t.label} aria-pressed={type === t.value} onClick={() => pick(setType)(t.value)}>{t.label}</button>
            ))}
          </div>
          <button className="lnk plain" onClick={resetFilters} disabled={!filtering}>Reset filters</button>
        </div>
        <div className="bpills" role="group" aria-label="Blood group">
          <button aria-pressed={blood === ''} onClick={() => pick(setBlood)('')}>All Blood Groups</button>
          {BLOOD_GROUPS.map((g) => (
            <button key={g} aria-pressed={blood === g} aria-label={`Blood group ${g}, ${data?.blood_counts[g] ?? 0} patients`} onClick={() => pick(setBlood)(g)}>
              {g}{data ? ` ${data.blood_counts[g]}` : ''}
            </button>
          ))}
        </div>
      </section>

      <div className="pcols">
        <section className="ptable" aria-label="Patient list" aria-busy={status === 'loading'}>
          {status === 'error' ? (
            <div className="empty err" role="alert">
              <b>Couldn’t load patients</b>
              {loadError} <button className="lnk" onClick={() => { setStatus('loading'); setRefresh((n) => n + 1) }}>Try again</button>
            </div>
          ) : status === 'loading' ? (
            <div className="plist2" aria-label="Loading patients"><div className="skel" /><div className="skel" /><div className="skel" /></div>
          ) : (
            <>
              <div className="cap" aria-hidden="true">
                <span>Patient</span><span>Age / Gender</span><span>Phone</span><span>Blood</span><span>Type</span><span className="r">Actions</span>
              </div>
              <ul className="plist2">
                {items.map((p) => (
                  <li key={p.id} className="prowc" tabIndex={0} aria-current={selected?.id === p.id}
                    onClick={() => setSelectedId(p.id)}
                    onKeyDown={(e) => {
                      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setSelectedId(p.id) }
                    }}>
                    <div className="who">
                      <span className={`ava g${p.id % 3}`}>{initials(p.name)}</span>
                      <div><b>{p.name}</b><small>#{p.patient_code}</small></div>
                    </div>
                    <span className="v">{dash(p.age)} / {sexLabel(p.gender)}</span>
                    <span className="v">{dash(p.phone)}</span>
                    <span><span className={`bg ${bloodClass(p.blood_group)}`}>{p.blood_group ?? '—'}</span></span>
                    <span><span className={`tb ${p.patient_type}`}>{TYPE_LABEL[p.patient_type]}</span></span>
                    <div className="acts">
                      <button className="act h" onClick={(e) => { e.stopPropagation(); setSelectedId(p.id); open('history', p) }} aria-label={`View history of ${p.name}`}>View History</button>
                      <button className="act e" onClick={(e) => { e.stopPropagation(); setSelectedId(p.id); setDialog({ kind: 'form', patient: p }) }} aria-label={`Edit ${p.name}`}>Edit</button>
                    </div>
                  </li>
                ))}
                {items.length === 0 && (
                  <li className="empty">
                    {filtering ? (
                      <><b>No patients match your search.</b>Try a different name, phone number or ID, or <button className="lnk" onClick={resetFilters}>reset the filters</button>.</>
                    ) : (
                      <><b>No patients yet.</b>Add the first patient to get started.</>
                    )}
                  </li>
                )}
              </ul>
              <div className="pfoot">
                <p className="meta" aria-live="polite">
                  {data && data.total > 0
                    ? <>Showing {items.length} of {data.total.toLocaleString()} {data.total === 1 ? 'patient' : 'patients'}</>
                    : null}
                </p>
                {data && <Pagination page={data.page} pages={data.pages} onPage={setPage} />}
              </div>
            </>
          )}
        </section>

        <aside className="pchart" aria-label="Patient chart">
          {selected ? (
            <>
              <div className="plbl">Patient chart</div>
              <div className="ptop">
                <span className={`ava g${selected.id % 3}`}>{initials(selected.name)}</span>
                <div><h2>{selected.name}</h2><small>#{selected.patient_code}</small></div>
                <span className={`bg lg ${bloodClass(selected.blood_group)}`}>{selected.blood_group ?? '—'}</span>
              </div>
              <Beat cls="cbeat" />
              <span className={`tb ${selected.patient_type}`}>{TYPE_LABEL[selected.patient_type]}</span>
              <dl className="ckv">
                <div><dt>Age / Gender</dt><dd>{dash(selected.age)} / {sexLabel(selected.gender)}</dd></div>
                <div><dt>Blood group</dt><dd>{dash(selected.blood_group)}</dd></div>
                <div><dt>Department</dt><dd>{dash(selected.department)}</dd></div>
                <div><dt>Phone</dt><dd>{dash(selected.phone)}</dd></div>
              </dl>

              {selected.admission && (
                <div className="cappt stay"><Icon name="bed" size={20} />
                  <div><b>{selected.admission.ward} · Bed {selected.admission.bed}</b><small>Admitted {shortDate(selected.admission.admitted_on)}</small></div>
                </div>
              )}
              {selected.next_appointment ? (
                <div className="cappt">
                  <time>{selected.next_appointment.time}</time>
                  <div><b>{selected.next_appointment.doctor}</b><small>{selected.next_appointment.department}, {dayWord(selected.next_appointment.date)}</small></div>
                  <span className={`apill ${selected.next_appointment.status}`}>{APPT_LABEL[selected.next_appointment.status] ?? selected.next_appointment.status}</span>
                </div>
              ) : (
                !selected.admission && <div className="cappt none">No upcoming appointment</div>
              )}

              <div className="cbtns">
                <button className="btn primary" onClick={() => setDialog({ kind: 'form', patient: selected })}>Edit Record</button>
                <button className="btn line" onClick={() => open('history', selected)}>View History</button>
                <button className="btn line" onClick={() => open('upload', selected)}>Upload Document</button>
                {selected.patient_type === 'inpatient'
                  ? <button className="btn amber" onClick={() => open('discharge', selected)}>Discharge Patient</button>
                  : <button className="btn violet" onClick={() => open('admit', selected)}>Admit Patient</button>}
              </div>
            </>
          ) : (
            <>
              <div className="plbl">Patient chart</div>
              <p className="meta">{status === 'ready' ? 'Select a patient to see their details.' : 'Details will show here once the list loads.'}</p>
            </>
          )}
        </aside>
      </div>

      {selected && (
        <section className="hstrip" aria-label={`History of ${selected.name}`}>
          <div className="hs-h">
            <h2>History: {selected.name}</h2>
            <button className="lnk plain" onClick={() => open('history', selected)}>View all ›</button>
          </div>
          {recent.length === 0 ? (
            <p className="meta" style={{ margin: '18px 0 0' }}>No history yet. Appointments, stays and documents will appear here.</p>
          ) : (
            <ol className="tl">
              {recent.map((r, i) => (
                <li key={r.key}>
                  <i aria-hidden="true" />
                  <small>{i === 0 ? 'Recent' : shortDate(r.date).toUpperCase()}</small>
                  <b>{r.title}</b>
                  <span>{r.subtitle}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {dialog?.kind === 'form' && <PatientFormModal patient={dialog.patient} onClose={() => setDialog(null)} onSave={save} />}
      {dialog?.kind === 'history' && <HistoryModal patient={dialog.patient} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'admit' && <AdmitModal patient={dialog.patient} onClose={() => setDialog(null)} onSave={(v) => admit(dialog.patient, v)} />}
      {dialog?.kind === 'discharge' && <DischargeModal patient={dialog.patient} onClose={() => setDialog(null)} onSave={(d) => discharge(dialog.patient, d)} />}
      {dialog?.kind === 'upload' && <UploadModal patient={dialog.patient} onClose={() => setDialog(null)} onSave={(f) => upload(dialog.patient, f)} />}

      {toast && (
        <div className={`toast ${toast.bad ? 'bad' : ''}`} role="status">
          {!toast.bad && <Icon name="check" />}{toast.text}
        </div>
      )}
    </>
  )
}
