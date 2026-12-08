import { useState } from 'react'
import type { FormEvent } from 'react'
import Modal from '../Modal'
import { Icon } from '../Icon'
import { api } from '../../api'
import type { Medicine } from '../../api'
import { catColor, monthPassed, num, readExpiry, rs, wholeNum } from '../../lib/pharmacy'

type Props = { categories: string[]; onClose: () => void; onSaved: (m: Medicine) => void }
const PRICE = /^\d{1,8}(\.\d{1,2})?$/
const defaultExpiry = () => `12/${new Date().getFullYear() + 2}`

export default function AddMedicineModal({ categories, onClose, onSaved }: Props) {
  const [name, setName] = useState('')
  const [strength, setStrength] = useState('')
  const [category, setCategory] = useState(categories[0] ?? 'Analgesic')
  const [stock, setStock] = useState('')
  const [price, setPrice] = useState('')
  const [expiry, setExpiry] = useState(defaultExpiry())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)
  const clear = (k: string) => setErrors((x) => ({ ...x, [k]: '' }))

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    const e: Record<string, string> = {}
    const n = name.trim()
    const ym = readExpiry(expiry)
    const units = stock.trim() === '' ? 0 : wholeNum(stock)
    if (n.length < 2) e.name = 'Enter the medicine name (at least 2 letters).'
    if (strength.trim().length > 30) e.strength = 'Keep the strength under 30 characters.'
    if (units === null) e.stock = 'Use a whole number such as 500.'
    if (!PRICE.test(price.trim())) e.price = 'Enter a price such as 33.50 (up to 2 decimals).'
    if (!ym) e.expiry = 'Use the format MM/YYYY, for example 08/2028.'
    else if (monthPassed(ym)) e.expiry = 'That month has already passed.'
    setErrors(e)
    if (Object.keys(e).length || !ym || units === null) return
    setSaving(true)
    setServerError('')
    try {
      onSaved(await api.addMedicine({ name: n, strength: strength.trim(), category, stock: units, unit_price: price.trim(), expiry: ym }))
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Something went wrong.')
      setSaving(false)
    }
  }

  const units = wholeNum(stock) ?? 0
  const unit = PRICE.test(price.trim()) ? Number(price) : 0

  return (
    <Modal title="Add New Medicine" subtitle="Add a medicine to the inventory" icon={<Icon name="plus" size={22} />}
      tint="linear-gradient(135deg, #1fb5f0, #3b6ff0)" onClose={onClose} locked={saving}>
      <form className="m-body" onSubmit={submit} noValidate>
        <div className="ph-prev">
          <span className="ph-ico" style={{ background: catColor(category).tile }}><Icon name="pill" size={22} /></span>
          <div>
            <b>{name.trim() ? `${name.trim()} ${strength.trim()}` : 'New medicine'}</b>
            <span className="ph-cat" style={{ color: catColor(category).text }}>{category}</span>
            <small>{num(units)} units · {rs(unit)} each · stock value {rs(units * unit)}</small>
          </div>
        </div>
        <div className="form" style={{ marginTop: 16 }}>
          <div>
            <label htmlFor="am-name">Medicine name</label>
            <input id="am-name" value={name} maxLength={100} autoFocus placeholder="e.g. Paracetamol" autoComplete="off"
              onChange={(e) => { setName(e.target.value); clear('name') }} aria-invalid={!!errors.name} aria-describedby={errors.name ? 'am-ne' : undefined} />
            {errors.name && <p className="fe" id="am-ne">{errors.name}</p>}
          </div>
          <div>
            <label htmlFor="am-str">Strength</label>
            <input id="am-str" value={strength} maxLength={30} placeholder="e.g. 500mg" autoComplete="off"
              onChange={(e) => { setStrength(e.target.value); clear('strength') }} aria-invalid={!!errors.strength} />
            {errors.strength && <p className="fe">{errors.strength}</p>}
          </div>
          <div className="full">
            <label htmlFor="am-cat">Category</label>
            <select id="am-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="unit-field">
            <label htmlFor="am-stock">Starting stock</label>
            <input id="am-stock" inputMode="numeric" value={stock} placeholder="e.g. 500" autoComplete="off"
              onChange={(e) => { setStock(e.target.value); clear('stock') }} aria-invalid={!!errors.stock} aria-describedby={errors.stock ? 'am-se' : undefined} />
            <span>units</span>
            {errors.stock && <p className="fe" id="am-se">{errors.stock}</p>}
          </div>
          <div>
            <label htmlFor="am-price">Unit price (Rs.)</label>
            <input id="am-price" inputMode="decimal" value={price} placeholder="Rs. 0.00" autoComplete="off"
              onChange={(e) => { setPrice(e.target.value); clear('price') }} aria-invalid={!!errors.price} aria-describedby={errors.price ? 'am-pe' : undefined} />
            {errors.price && <p className="fe" id="am-pe">{errors.price}</p>}
          </div>
          <div className="full cal-field">
            <label htmlFor="am-exp">Expiry date</label>
            <input id="am-exp" value={expiry} placeholder="MM/YYYY" maxLength={7} autoComplete="off"
              onChange={(e) => { setExpiry(e.target.value); clear('expiry') }} aria-invalid={!!errors.expiry} aria-describedby={errors.expiry ? 'am-ee' : undefined} />
            <Icon name="cal" size={18} />
            {errors.expiry && <p className="fe" id="am-ee">{errors.expiry}</p>}
          </div>
        </div>
        {serverError && <p className="form-err" role="alert">{serverError}</p>}
        <div className="m-foot">
          <button type="button" className="btn ghost-b" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving}><Icon name="check" size={16} />{saving ? 'Adding…' : 'Add Medicine'}</button>
        </div>
      </form>
    </Modal>
  )
}
