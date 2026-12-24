import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { api, ApiError, money, SIZES, type Extra, type Menu, type MenuItem, type OrderLine, type Quote, type Size } from '../api'
import { useBasket } from '../basketContext'
import TopBar from '../TopBar'
import { useQuote } from '../useQuote'
import './KioskMenu.css'

export default function KioskMenu() {
  const [menu, setMenu] = useState<Menu | null>(null)
  const [loadError, setLoadError] = useState('')
  const [category, setCategory] = useState<string | null>(null)

  useEffect(() => {
    api.menu().then(setMenu, (e: ApiError) => setLoadError(e.message))
  }, [])

  const categories = menu ? menu.categories.filter((c) => menu.items.some((i) => i.category === c)) : []
  const items = menu?.items.filter((i) => category === null || i.category === category) ?? []

  return (
    <>
      <TopBar>
        <Link to="/setup">Menu setup</Link>
      </TopBar>
      <main className="page">
        <h1 className="page-title">Menu</h1>
        {loadError && <p className="error-text">{loadError}</p>}
        {!menu && !loadError && <p className="muted">Loading menu…</p>}
        {menu && (
          <>
            <div className="chips" role="group" aria-label="Category">
              <button className="chip" aria-pressed={category === null} onClick={() => setCategory(null)}>
                All
              </button>
              {categories.map((c) => (
                <button key={c} className="chip" aria-pressed={category === c} onClick={() => setCategory(c)}>
                  {c}s
                </button>
              ))}
            </div>
            {menu.items.length === 0 && <p className="muted">Nothing on the menu right now.</p>}
            <div className="product-grid">
              {items.map((item) => (
                <ProductCard key={item.id} item={item} extras={menu.extras} />
              ))}
            </div>
            <BasketCard menu={menu} />
          </>
        )}
      </main>
    </>
  )
}

function ProductCard({ item, extras }: { item: MenuItem; extras: Extra[] }) {
  const basket = useBasket()
  const [size, setSize] = useState<Size>('M')
  const [extraIds, setExtraIds] = useState<number[]>([])
  const [added, setAdded] = useState(false)

  useEffect(() => {
    if (!added) return
    const timer = setTimeout(() => setAdded(false), 1200)
    return () => clearTimeout(timer)
  }, [added])

  return (
    <article className="card product">
      <header className="product-head">
        <h2 className="product-name">{item.name}</h2>
        <span className="badge">{item.category}</span>
      </header>
      <p className="muted product-desc">{item.description}</p>
      <SizePicker item={item} size={size} onChange={setSize} />
      <ExtraPicker extras={extras} selected={extraIds} onChange={setExtraIds} />
      <button
        className="btn-solid"
        onClick={() => {
          basket.add(item.id!, size, extraIds)
          setExtraIds([])
          setAdded(true)
        }}
      >
        {added ? 'Added ✓' : 'Add to basket'}
      </button>
    </article>
  )
}

function SizePicker({ item, size, onChange }: { item: MenuItem; size: Size; onChange: (s: Size) => void }) {
  return (
    <div className="sizes" role="group" aria-label={`${item.name} size`}>
      {SIZES.map((s) => (
        <button key={s} className="size" aria-pressed={size === s} onClick={() => onChange(s)}>
          <strong>{s}</strong>
          <span>{item.isFree ? 'Free' : money(item[`price${s}`] ?? 0)}</span>
        </button>
      ))}
    </div>
  )
}

function ExtraPicker(props: { extras: Extra[]; selected: number[]; onChange: (ids: number[]) => void }) {
  if (props.extras.length === 0) return null
  return (
    <div className="extras" role="group" aria-label="Extras">
      {props.extras.map((extra) => {
        const on = props.selected.includes(extra.id!)
        return (
          <button
            key={extra.id}
            className="extra"
            aria-pressed={on}
            onClick={() =>
              props.onChange(on ? props.selected.filter((id) => id !== extra.id) : [...props.selected, extra.id!])
            }
          >
            + {extra.name} {extra.isFree ? '' : money(extra.price ?? 0)}
          </button>
        )
      })}
    </div>
  )
}

function BasketCard({ menu }: { menu: Menu }) {
  const basket = useBasket()
  const navigate = useNavigate()
  const { quote, error } = useQuote(basket.lines, basket.phone)
  const [editing, setEditing] = useState<number | null>(null)

  const itemFor = (line: OrderLine) => menu.items.find((i) => i.id === line.menuItemId)
  const extraName = (id: number) => menu.extras.find((e) => e.id === id)?.name ?? 'Unavailable extra'
  const pricedLine = (i: number): Quote['lines'][number] | undefined =>
    quote?.lines.length === basket.lines.length ? quote.lines[i] : undefined

  return (
    <section className="card basket">
      <h2 className="card-title">Your basket</h2>
      {basket.lines.length === 0 && <p className="muted">Your basket is empty. Choose a drink above.</p>}
      {basket.lines.map((line, i) => {
        const item = itemFor(line)
        return (
          <div key={i} className="basket-line">
            <div className="basket-line-main">
              <div>
                <div className="strong">
                  {item?.name ?? 'No longer on the menu'} · {line.size}
                </div>
                <div className="muted">
                  {line.extraIds.length ? line.extraIds.map((id) => `+ ${extraName(id)}`).join(', ') : 'No extras'}
                </div>
              </div>
              <span className="strong">{pricedLine(i) ? money(pricedLine(i)!.lineTotal) : '…'}</span>
            </div>
            <div className="basket-line-controls">
              <div className="qty" role="group" aria-label="Quantity">
                <button
                  aria-label="One less"
                  onClick={() =>
                    line.quantity === 1 ? basket.remove(i) : basket.update(i, { ...line, quantity: line.quantity - 1 })
                  }
                >
                  −
                </button>
                <span aria-live="polite">{line.quantity}</span>
                <button
                  aria-label="One more"
                  disabled={line.quantity >= 20}
                  onClick={() => basket.update(i, { ...line, quantity: line.quantity + 1 })}
                >
                  +
                </button>
              </div>
              {item && (
                <button className="link-btn" onClick={() => setEditing(editing === i ? null : i)}>
                  {editing === i ? 'Done' : 'Edit'}
                </button>
              )}
              <button
                className="link-btn danger"
                onClick={() => {
                  basket.remove(i)
                  setEditing(null)
                }}
              >
                Remove
              </button>
            </div>
            {editing === i && item && (
              <div className="basket-line-edit">
                <SizePicker item={item} size={line.size} onChange={(size) => basket.update(i, { ...line, size })} />
                <ExtraPicker
                  extras={menu.extras}
                  selected={line.extraIds}
                  onChange={(extraIds) => basket.update(i, { ...line, extraIds })}
                />
              </div>
            )}
          </div>
        )
      })}

      <PunchCard
        size={menu.punchCardSize}
        result={quote?.punchCard ?? null}
        phone={basket.phone}
        onPhone={basket.setPhone}
        phoneError={error?.field === 'phone' ? error.message : ''}
      />

      {error && error.field !== 'phone' && <p className="error-text">{error.message}</p>}

      {quote && quote.punchDiscount > 0 && (
        <div className="sum-row muted">
          <span>Free drink (punch card)</span>
          <span>−{money(quote.punchDiscount)}</span>
        </div>
      )}
      <div className="sum-row subtotal">
        <span>{quote && quote.punchDiscount > 0 ? 'Total' : 'Subtotal'}</span>
        <span>{quote ? money(quote.subtotal - quote.punchDiscount) : money(0)}</span>
      </div>

      <button
        className="btn-primary"
        disabled={basket.lines.length === 0 || !quote || !!error}
        onClick={() => navigate('/checkout')}
      >
        Pickup time
      </button>
    </section>
  )
}

/** The design's orange punch-card panel, with the optional phone number the card belongs to. */
function PunchCard(props: {
  size: number
  result: Quote['punchCard']
  phone: string
  onPhone: (phone: string) => void
  phoneError: string
}) {
  const punches = props.result?.before ?? 0
  return (
    <div className="punch">
      <div className="punch-head">
        <span className="strong">Punch card</span>
        {props.result && (
          <span className="strong">
            {punches} of {props.size} drinks
          </span>
        )}
      </div>
      {props.result && (
        <div className="punch-bar" role="progressbar" aria-valuemin={0} aria-valuemax={props.size} aria-valuenow={punches}>
          <div style={{ width: `${(punches / props.size) * 100}%` }} />
        </div>
      )}
      <p className="punch-note">
        Your {ordinal(props.size)} drink is free.
        {props.result && props.result.freeDrinks > 0 &&
          ` This order includes ${props.result.freeDrinks === 1 ? 'a free drink' : `${props.result.freeDrinks} free drinks`}!`}
      </p>
      <label className="field punch-phone">
        Mobile phone (optional, to collect punches)
        <input
          className="input"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="050-555-0142"
          value={props.phone}
          aria-invalid={!!props.phoneError}
          onChange={(e) => props.onPhone(e.target.value)}
        />
      </label>
      {props.phoneError && <p className="error-text">{props.phoneError}</p>}
    </div>
  )
}

function ordinal(n: number) {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${suffix}`
}
