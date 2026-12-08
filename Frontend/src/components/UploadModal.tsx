import { useRef, useState } from 'react'
import type { DragEvent, FormEvent } from 'react'
import Modal from './Modal'
import { Icon } from './Icon'
import type { Patient } from '../api'

export const DOC_TYPES = ['Lab report', 'Imaging', 'Prescription', 'Referral letter', 'Consent form', 'Other']
const OK = ['application/pdf', 'image/jpeg', 'image/png']
const MAX = 10 * 1024 * 1024

type Props = { patient: Patient; onClose: () => void; onSave: (form: FormData) => Promise<void> }

const sizeText = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

export default function UploadModal({ patient, onClose, onSave }: Props) {
  const [type, setType] = useState(DOC_TYPES[0])
  const [title, setTitle] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [over, setOver] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  function pick(f: File | undefined) {
    if (!f) return
    if (!OK.includes(f.type)) return setErrors((e) => ({ ...e, file: 'Only PDF, JPG or PNG files are allowed.' }))
    if (f.size > MAX) return setErrors((e) => ({ ...e, file: 'That file is over 10 MB.' }))
    setFile(f)
    setErrors((e) => ({ ...e, file: '' }))
  }
  function drop(ev: DragEvent) {
    ev.preventDefault()
    setOver(false)
    pick(ev.dataTransfer.files[0])
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    const e: Record<string, string> = {}
    if (!title.trim()) e.title = 'Give the document a title.'
    if (!file) e.file = 'Choose a file to upload.'
    setErrors(e)
    if (Object.keys(e).length || !file) return
    const form = new FormData()
    form.append('doc_type', type)
    form.append('title', title.trim())
    form.append('file', file) // keep the file LAST so the server has read the text fields first
    setSaving(true)
    setServerError('')
    try {
      await onSave(form)
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  return (
    <Modal title="Upload Document" subtitle="Attach a file to this patient’s record" icon={<Icon name="upload" size={22} />}
      tint="linear-gradient(135deg,#34d399,#14b8a6)" onClose={onClose} locked={saving} small>
      <form className="m-body" onSubmit={submit} noValidate>
        <div className="pcard slim">
          <div><b>{patient.name}</b><em>{patient.patient_code}</em></div>
          <span className={`tb ${patient.patient_type}`}>{patient.patient_type === 'inpatient' ? 'Inpatient' : 'Outpatient'}</span>
        </div>
        <div className="form" style={{ marginTop: 16 }}>
          <div className="full">
            <label htmlFor="u-type">Document type</label>
            <select id="u-type" value={type} onChange={(e) => setType(e.target.value)} autoFocus>
              {DOC_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div className="full">
            <label htmlFor="u-title">Document title</label>
            <input id="u-title" value={title} onChange={(e) => { setTitle(e.target.value); setErrors((x) => ({ ...x, title: '' })) }} placeholder="e.g. Blood panel #4928" maxLength={100} autoComplete="off"
              aria-invalid={!!errors.title} aria-describedby={errors.title ? 'u-title-e' : undefined} />
            {errors.title && <p className="fe" id="u-title-e">{errors.title}</p>}
          </div>
          <div className="full">
            <span className="lbl" id="u-file-l">File</span>
            <button type="button" className={`drop ${over ? 'over' : ''}`} aria-labelledby="u-file-l u-drop-t"
              onClick={() => input.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={drop}>
              <Icon name={file ? 'file' : 'upload'} size={20} />
              <b id="u-drop-t">{file ? file.name : 'Drop a file here or click to browse'}</b>
              <small>{file ? sizeText(file.size) : 'PDF, JPG or PNG, up to 10 MB'}</small>
            </button>
            <input ref={input} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" hidden
              onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
            {errors.file && <p className="fe" role="alert">{errors.file}</p>}
          </div>
        </div>
        {serverError && <p className="form-err" role="alert">{serverError}</p>}
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving}><Icon name="upload" />{saving ? 'Uploading…' : 'Upload File'}</button>
        </div>
      </form>
    </Modal>
  )
}
