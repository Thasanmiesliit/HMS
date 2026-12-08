import { useState } from 'react'
import type { FormEvent } from 'react'
import Modal from './Modal'
import { Icon } from './Icon'

type Props = { name: string; onClose: () => void; onSave: (password: string) => Promise<void> }

export default function PasswordModal({ name, onClose, onSave }: Props) {
  const [pw, setPw] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    if (pw.length < 8) return setError('Use at least 8 characters.')
    if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return setError('Include at least one letter and one number.')
    if (pw.length > 72) return setError('Use 72 characters or fewer.')
    setSaving(true)
    setError('')
    try {
      await onSave(pw)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  return (
    <Modal title="Change Password" subtitle={name} icon={<Icon name="lock" size={22} />} tint="linear-gradient(135deg, #1fb5f0, #3b6ff0)" onClose={onClose} locked={saving}>
      <form className="m-body" onSubmit={submit} noValidate>
        <div className="form">
          <div className="full">
            <label htmlFor="pw-new">New password</label>
            <div className="pw-field">
              <input id="pw-new" type={show ? 'text' : 'password'} value={pw} autoComplete="new-password" autoFocus placeholder="Enter a new password"
                onChange={(e) => { setPw(e.target.value); setError('') }} aria-invalid={!!error} aria-describedby="pw-help" />
              <button type="button" className="eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
                <Icon name={show ? 'eyeoff' : 'eye'} />
              </button>
            </div>
            <p className={error ? 'fe' : 'hint'} id="pw-help" role={error ? 'alert' : undefined}>{error || 'At least 8 characters, with a letter and a number.'}</p>
          </div>
        </div>
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving}><Icon name="check" size={16} />{saving ? 'Updating…' : 'Update Password'}</button>
        </div>
      </form>
    </Modal>
  )
}
