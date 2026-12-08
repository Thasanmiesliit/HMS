import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAccess } from '../lib/access'
import type { Mod } from '../lib/access'

// Shows the page only to roles allowed to open it; everyone else sees a short explanation.
export default function Gate({ mod, children }: { mod: Mod; children: ReactNode }) {
  const { open, role } = useAccess()
  if (open(mod)) return <>{children}</>
  return (
    <div className="empty err" role="alert" style={{ maxWidth: 560 }}>
      <b>You don’t have access to this page</b>
      Your role ({role ?? 'unknown'}) can’t open it. If you think this is a mistake, ask an administrator. <Link className="lnk" to="/dashboard">Back to Dashboard</Link>
    </div>
  )
}
