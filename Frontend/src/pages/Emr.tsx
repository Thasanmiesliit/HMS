import { useAccess } from '../lib/access'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api'
import type { Doctor, LabCatalog, LabPage, LabStatus, LabTest, Patient } from '../api'
import { Icon } from '../components/Icon'
import PatientPicker from '../components/PatientPicker'
import type { PickedPatient } from '../components/PatientPicker'
import HistoryModal from '../components/HistoryModal'
import Pagination from '../components/Pagination'
import RequestLabModal from '../components/lab/RequestLabModal'
import CollectSampleModal from '../components/lab/CollectSampleModal'
import EnterResultModal from '../components/lab/EnterResultModal'
import LabResultModal from '../components/lab/LabResultModal'
import { LabPill, LabProgress } from '../components/lab/LabBits'
import { bloodClass, initials, sexLabel } from '../lib/format'
import { LAB_LABEL, LAB_ORDER } from '../lib/lab'

type Modal = { kind: 'request' } | { kind: 'collect' | 'result' | 'view'; test: LabTest } | { kind: 'history' } | null

export default function Emr() {
  const canSave = useAccess().change('emr')
  // ---- EMR form ----
  const [picked, setPicked] = useState<PickedPatient | null>(null)
  const [patient, setPatient] = useState<Patient | null>(null)
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [doctorId, setDoctorId] = useState('')
  const [diagnosis, setDiagnosis] = useState('')
  const [rx, setRx] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  // ---- laboratory ----
  const [status, setStatus] = useState<'' | LabStatus>('')
  const [page, setPage] = useState(1)
  const [lab, setLab] = useState<LabPage | null>(null)
  const [labError, setLabError] = useState('')
  const [tick, setTick] = useState(0)
  const [catalog, setCatalog] = useState<LabCatalog | null>(null)
  const [modal, setModal] = useState<Modal>(null)
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  const showToast = useCallback((text: string, bad?: boolean) => {
    setToast({ text, bad })
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3200)
  }, [])

  // the Dashboard's "View EMR" button opens this page with ?patient=ID
  const [params, setParams] = useSearchParams()
  useEffect(() => {
    const id = Number(params.get('patient'))
    if (!params.has('patient')) return
    setParams({}, { replace: true })
    if (Number.isInteger(id) && id > 0) api.getPatient(id).then((p) => setPicked({ id: p.id, name: p.name, patient_code: p.patient_code }), () => {})
  }, [params, setParams])

  useEffect(() => {
    api.listDoctors().then(setDoctors, () => {})
    api.labCatalog().then(setCatalog, () => {})
    return () => window.clearTimeout(toastTimer.current)
  }, [])

  useEffect(() => {
    let live = true
    api.listLab({ status, page })
      .then((d) => { if (live) { setLab(d); setLabError(''); if (d.page !== page) setPage(d.page) } })
      .catch((e) => { if (live) setLabError(e instanceof Error ? e.message : 'Failed to load lab tests.') })
    return () => { live = false }
  }, [status, page, tick])

  // when a patient is chosen: load their details and guess the attending doctor
  useEffect(() => {
    if (!picked) { setPatient(null); return }
    let live = true
    api.getPatient(picked.id).then((p) => live && setPatient(p), () => {})
    api.emrContext(picked.id).then((c) => live && setDoctorId(c.doctor_id ? String(c.doctor_id) : ''), () => {})
    return () => { live = false }
  }, [picked])

  async function save(ev: FormEvent) {
    ev.preventDefault()
    const e: Record<string, string> = {}
    if (!picked) e.patient = 'Choose a patient.'
    if (diagnosis.trim().length < 3) e.diagnosis = 'Write the diagnosis or clinical notes.'
    setErrors(e)
    if (Object.keys(e).length || !picked) return
    setSaving(true)
    setServerError('')
    try {
      await api.saveEmr({ patient_id: picked.id, doctor_id: doctorId ? Number(doctorId) : null, diagnosis: diagnosis.trim(), prescription: rx.trim() })
      showToast(`Record saved for ${picked.name}`)
      setDiagnosis('')
      setRx('')
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setSaving(false)
    }
  }

  const clearForm = () => { setDiagnosis(''); setRx(''); setErrors({}); setServerError('') }
  const refresh = () => setTick((t) => t + 1)
  const done = (text: string) => { setModal(null); showToast(text); refresh() }
  const c = lab?.counts

  return (
    <>
      <section className="pbanner">
        <svg className="beat" viewBox="0 0 560 120" preserveAspectRatio="none" aria-hidden="true">
          <path pathLength="1" d="M0 78 H330 l12 -9 l12 9 H410 l14 8 l16 -72 l18 100 l14 -36 H520 l10 -10 l12 10 H560" />
        </svg>
        <div className="dtxt">
          <div className="eyebrow">Clinical records · Laboratory</div>
          <h1>Electronic Medical Records &amp; Laboratory</h1>
          <div className="dchips">
            <span className="dchip"><i style={{ background: '#38bdf8' }} />{c?.requested ?? 0} requested</span>
            <span className="dchip"><i style={{ background: '#ffd02f' }} />{c?.sample_collected ?? 0} sample collected</span>
            <span className="dchip"><i style={{ background: '#2ee59d' }} />{c?.completed ?? 0} completed</span>
          </div>
        </div>
        <button className="btn primary pbtn" onClick={() => setModal({ kind: 'request' })}><Icon name="flask" />Request Lab Test</button>
      </section>

      <div className="emr-cols">
        {/* ---------- EMR ---------- */}
        <section className="acard ecard" aria-labelledby="emr-h">
          <h2 id="emr-h">Electronic Medical Record (EMR)</h2>
          <p className="esub">Write the diagnosis and treatment plan for the selected patient.</p>

          {patient ? (
            <div className="pcard" style={{ marginTop: 18 }}>
              <span className="ava">{initials(patient.name)}</span>
              <div>
                <b>{patient.name}</b>
                <small>#{patient.patient_code} · {patient.age ?? '—'} / {sexLabel(patient.gender)}</small>
              </div>
              {patient.blood_group && <span className={`bg lg ${bloodClass(patient.blood_group)}`}>Blood {patient.blood_group}</span>}
            </div>
          ) : (
            <div className="pcard empty-pc" style={{ marginTop: 18 }}><div><b>No patient selected</b><small>Choose a patient below to start a record.</small></div></div>
          )}

          <form className="form emr-form" onSubmit={save} noValidate>
            <div className="full">
              <span className="lbl" id="emr-p">Select patient</span>
              <PatientPicker value={picked} onChange={(p) => { setPicked(p); setErrors((x) => ({ ...x, patient: '' })); if (!p) setDoctorId('') }} invalid={!!errors.patient} errorId="emr-pe" />
              {errors.patient && <p className="fe" id="emr-pe">{errors.patient}</p>}
            </div>
            <div className="full">
              <button type="button" className="btn line hist" disabled={!picked} onClick={() => setModal({ kind: 'history' })}
                title={picked ? undefined : 'Choose a patient first'}><Icon name="history" size={18} />Treatment History</button>
            </div>
            <div className="full">
              <label htmlFor="emr-doc">Attending doctor (optional)</label>
              <select id="emr-doc" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                <option value="">Not recorded</option>
                {doctors.map((d) => <option key={d.id} value={d.id}>{d.name} · {d.department}</option>)}
              </select>
            </div>
            <div className="full">
              <label htmlFor="emr-dx">Diagnosis &amp; clinical notes</label>
              <textarea id="emr-dx" rows={5} maxLength={2000} value={diagnosis} placeholder="e.g. Patient presents with mild hypertension and chest discomfort. EKG performed."
                onChange={(e) => { setDiagnosis(e.target.value); setErrors((x) => ({ ...x, diagnosis: '' })) }}
                aria-invalid={!!errors.diagnosis} aria-describedby={errors.diagnosis ? 'emr-dxe' : undefined} />
              {errors.diagnosis && <p className="fe" id="emr-dxe">{errors.diagnosis}</p>}
            </div>
            <div className="full">
              <label htmlFor="emr-rx"><i className="rxtag">Rx</i>Prescription &amp; treatment plan</label>
              <textarea id="emr-rx" rows={4} maxLength={2000} value={rx} onChange={(e) => setRx(e.target.value)} placeholder="e.g. Lisinopril 10mg daily. Follow-up in 2 weeks." />
            </div>
            {serverError && <p className="form-err full" role="alert">{serverError}</p>}
            {canSave ? (
              <div className="full emr-actions">
              <button type="submit" className="btn primary" disabled={saving}>{saving ? 'Saving…' : 'Save EMR & Prescriptions'}</button>
              <button type="button" className="btn line" onClick={clearForm} disabled={saving}>Clear form</button>
            </div>
            ) : <p className="meta full">Your role can read medical records but not write them.</p>}
          </form>
        </section>

        {/* ---------- Laboratory ---------- */}
        <section className="acard ecard" aria-labelledby="lab-h">
          <h2 id="lab-h">Laboratory Test Management</h2>
          <p className="esub">Follow each test from request to result.</p>

          <div className="lstats" role="group" aria-label="Filter tests by stage">
            {LAB_ORDER.map((s) => (
              <button key={s} className={s} aria-pressed={status === s} onClick={() => { setStatus(status === s ? '' : s); setPage(1) }}>
                <strong>{c?.[s] ?? 0}</strong><span>{s === 'sample_collected' ? 'Sample collected' : LAB_LABEL[s]}</span>
              </button>
            ))}
          </div>

          {labError ? (
            <div className="empty err" role="alert" style={{ marginTop: 16 }}><b>Couldn’t load lab tests</b>{labError} <button className="lnk" onClick={refresh}>Try again</button></div>
          ) : !lab ? (
            <div className="skel" style={{ height: 240, marginTop: 16 }} aria-busy="true" aria-label="Loading lab tests" />
          ) : (
            <>
              <ul className="llist">
                {lab.items.map((t) => (
                  <li key={t.id} className={`ltest${t.priority === 'urgent' ? ' urgent' : ''}`}>
                    <div className="lt-top">
                      <div className="lt-who">
                        <b>{t.test_name}{t.priority === 'urgent' && <em className="urg">Urgent</em>}</b>
                        <small>{t.patient_name}</small>
                      </div>
                      <LabPill status={t.status} />
                      {t.status === 'completed' && <button className="btn line sm" onClick={() => setModal({ kind: 'view', test: t })} aria-label={`View result of ${t.test_name} for ${t.patient_name}`}>View</button>}
                      {t.status === 'sample_collected' && <button className="btn primary sm" onClick={() => setModal({ kind: 'result', test: t })} aria-label={`Enter result of ${t.test_name} for ${t.patient_name}`}>Enter Result</button>}
                      {t.status === 'requested' && <button className="btn primary sm" onClick={() => setModal({ kind: 'collect', test: t })} aria-label={`Collect sample for ${t.test_name} of ${t.patient_name}`}>Collect Sample</button>}
                    </div>
                    <LabProgress status={t.status} />
                    {t.notes && t.status === 'requested' && <p className="lnote">Note: {t.notes}</p>}
                  </li>
                ))}
                {lab.items.length === 0 && (
                  <li className="empty"><b>{status ? `No ${LAB_LABEL[status].toLowerCase()} tests.` : 'No lab tests yet.'}</b>Use “Request Lab Test” to send one to the laboratory.</li>
                )}
              </ul>
              <div className="afoot" style={{ paddingTop: 12 }}>
                <p className="meta" aria-live="polite">Showing {lab.items.length} of {lab.total} {lab.total === 1 ? 'test' : 'tests'}{status ? ` · ${LAB_LABEL[status].toLowerCase()}` : ''}</p>
                <Pagination page={lab.page} pages={lab.pages} onPage={setPage} />
              </div>
            </>
          )}
        </section>
      </div>

      {modal?.kind === 'request' && (
        <RequestLabModal catalog={catalog} initialPatient={picked} onClose={() => setModal(null)}
          onSaved={(t) => { setStatus(''); setPage(1); done(`${t.test_name} requested for ${t.patient_name}`) }} />
      )}
      {modal?.kind === 'collect' && (
        <CollectSampleModal test={modal.test} catalog={catalog} onClose={() => setModal(null)} onSaved={(t) => done(`Sample collected for ${t.patient_name}`)} />
      )}
      {modal?.kind === 'result' && (
        <EnterResultModal test={modal.test} catalog={catalog} onClose={() => setModal(null)} onSaved={(t) => done(`${t.test_name} completed for ${t.patient_name}`)} />
      )}
      {modal?.kind === 'view' && <LabResultModal test={modal.test} onClose={() => setModal(null)} />}
      {modal?.kind === 'history' && picked && <HistoryModal patient={picked} initialFilter="treatment" onClose={() => setModal(null)} />}

      {toast && <div className={`toast ${toast.bad ? 'bad' : ''}`} role="status">{!toast.bad && <Icon name="check" />}{toast.text}</div>}
    </>
  )
}
