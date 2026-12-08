import type { ReactNode } from 'react'
import Modal from './Modal'

type Props = {
  title: string
  confirmLabel: string
  busy?: boolean
  busyLabel?: string
  cancelLabel?: string
  onConfirm: () => void
  onCancel: () => void
  children: ReactNode
}

export default function ConfirmDialog({ title, confirmLabel, busy, busyLabel = 'Deleting…', cancelLabel = 'Cancel', onConfirm, onCancel, children }: Props) {
  return (
    <Modal title={title} onClose={onCancel} small alert locked={busy} hideClose>
      <div className="m-body confirm">
        <p>{children}</p>
        <div className="m-foot">
          <button className="btn ghost-b" autoFocus onClick={onCancel} disabled={busy}>{cancelLabel}</button>
          <button className="btn danger" onClick={onConfirm} disabled={busy}>{busy ? busyLabel : confirmLabel}</button>
        </div>
      </div>
    </Modal>
  )
}
