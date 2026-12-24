import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useBlocker, useNavigate } from 'react-router'
import { api, ApiError, money, phoneLooksComplete, pickupDay, type PlacedOrder, type Quote, type Slot, type SlotsResponse } from '../api'
import { useBasket } from '../basketContext'
import TopBar from '../TopBar'
import { useQuote } from '../useQuote'
import './Checkout.css'

/** Two rows on the kiosk, like the design; the rest are one tap away. */
const FIRST_SLOTS = 14

export default function Checkout() {
  const basket = useBasket()
  const navigate = useNavigate()
  const [slots, setSlots] = useState<SlotsResponse | null>(null)
  const [slotsError, setSlotsError] = useState('')
  const [picked, setPicked] = useState<Slot | null>(null)
  const [banner, setBanner] = useState('')
  const [name, setName] = useState('')
  const [couponInput, setCouponInput] = useState('')
  const [coupon, setCoupon] = useState<{ code: string; message: string } | null>(null)
  const [couponError, setCouponError] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [placing, setPlacing] = useState(false)
  useBlocker(placing) // stay for the answer: leaving would save the order but never show its confirmation
  const [placed, setPlaced] = useState<PlacedOrder | null>(null)
  const [showAllSlots, setShowAllSlots] = useState(false)
  const typedCode = couponInput.trim().toUpperCase()
  const applied = coupon?.code === typedCode ? coupon : null // editing the code takes the discount off again
  const { quote, error: quoteError } = useQuote(basket.lines, basket.phone, applied?.code)

  const loadSlots = useCallback(() => {
    api.slots().then(
      (next) => {
        setSlots(next)
        setSlotsError('')
      },
      (e: ApiError) => setSlotsError(e.message),
    )
  }, [])

  useEffect(() => {
    loadSlots()
    const timer = setInterval(loadSlots, 30_000)
    return () => clearInterval(timer)
  }, [loadSlots])

  // The picked time as of the last check: it may have filled up, or started, while the customer was typing.
  const latest = slots?.slots.find((s) => s.id === picked?.id)
  const slot = latest && latest.remaining > 0 ? latest : null
  const lostSlot =
    picked && slots && !slot && !placing
      ? `${picked.time} ${latest ? 'just filled up' : 'has already passed'}. Please choose another pickup time.`
      : ''
  const notice = lostSlot || banner

  const couponRef = useRef<HTMLInputElement>(null)
  const bannerRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (banner) bannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [banner])

  if (placed) return <OrderPlaced order={placed} onDone={() => navigate('/')} />
  if (basket.lines.length === 0) return <Navigate to="/" replace />

  const applyCoupon = async () => {
    setCouponError('')
    if (!typedCode) return
    try {
      const q = await api.quote({ lines: basket.lines, couponCode: typedCode })
      setCoupon({ code: typedCode, message: `${typedCode} applied: ${q.couponPercent}% off your order.` })
    } catch (e) {
      setCoupon(null)
      setCouponError((e as ApiError).message)
    }
  }

  const placeOrder = async () => {
    const missing: Record<string, string> = {}
    if (!name.trim()) missing.name = 'Please enter your name.'
    if (!phoneLooksComplete(basket.phone)) missing.phone = 'Please enter a valid mobile phone number.'
    if (!slot) missing.slotId = 'Please choose a pickup time.'
    setErrors(missing)
    if (!slot || Object.keys(missing).length > 0) return

    setPlacing(true)
    setBanner('')
    try {
      setPlaced(
        // The code as typed, even if Apply was never pressed: a good one counts and a bad one stops the order.
        await api.placeOrder({ lines: basket.lines, name, phone: basket.phone, couponCode: typedCode || undefined, slotId: slot.id }),
      )
      basket.clear() // now, not on "Start a new order": a refresh must not bring a placed order back
    } catch (e) {
      const err = e as ApiError
      if (err.field === 'slotId' || err.code === 'slot_full') {
        setBanner(err.message)
        setPicked(null)
        loadSlots()
      } else if (err.field === 'couponCode') {
        setCoupon(null)
        setCouponError(err.message)
        couponRef.current?.focus()
      } else if (err.field === 'name' || err.field === 'phone') {
        setErrors({ [err.field]: err.message })
      } else if (err.field === 'lines') {
        setBanner(`${err.message} Go back to the menu to change your basket.`)
      } else {
        setBanner(err.message)
      }
    } finally {
      setPlacing(false)
    }
  }

  return (
    <>
      <TopBar>
        <Link to="/">Back to menu</Link>
      </TopBar>
      <main className="page">
        <h1 className="page-title">Checkout</h1>

        <section className="card">
          <div className="card-head">
            <h2 className="card-title">Pickup time{slots && ` · ${slots.branch}`}</h2>
            <span className="muted">{slots && `${slots.isToday ? 'Today' : pickupDay(false, slots.date)}, 10-minute slots`}</span>
          </div>
          {slots && slots.slots.length === 0 && <p className="muted">No pickup times are left. Please ask the staff.</p>}
          <div className="slots" role="radiogroup" aria-label="Pickup time">
            {slots?.slots.slice(0, showAllSlots ? undefined : FIRST_SLOTS).map((s) => {
              const full = s.remaining <= 0
              const selected = s.id === slot?.id
              return (
                <button
                  key={s.id}
                  role="radio"
                  aria-checked={selected}
                  disabled={full}
                  className={`slot${full ? ' full' : ''}${selected ? ' selected' : ''}`}
                  onClick={() => {
                    setPicked(s)
                    setBanner('')
                    setErrors({ ...errors, slotId: '' })
                  }}
                >
                  <span className="slot-time">{s.time}</span>
                  <span className="slot-state">{full ? 'Full' : selected ? 'Selected' : `${s.remaining} left`}</span>
                </button>
              )
            })}
          </div>
          {!showAllSlots && (slots?.slots.length ?? 0) > FIRST_SLOTS && (
            <button className="link-btn more-slots" onClick={() => setShowAllSlots(true)}>
              Show later times
            </button>
          )}
          {slotsError && <p className="error-text">{slotsError}</p>}
          {errors.slotId && !lostSlot && <p className="error-text">{errors.slotId}</p>}
          {notice && (
            <p className="notice" role="alert" ref={bannerRef}>
              <strong>{notice.split('. ')[0]}.</strong> {notice.split('. ').slice(1).join('. ')}
            </p>
          )}
        </section>

        <section className="card">
          <h2 className="card-title">Your details</h2>
          <div className="details">
            <label className="field">
              Name
              <input
                className="input"
                autoComplete="name"
                value={name}
                aria-invalid={!!errors.name}
                onChange={(e) => setName(e.target.value)}
              />
              {errors.name && <span className="error-text">{errors.name}</span>}
            </label>
            <label className="field">
              Mobile phone
              <input
                className="input"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="050-555-0142"
                value={basket.phone}
                aria-invalid={!!errors.phone}
                onChange={(e) => basket.setPhone(e.target.value)}
              />
              {errors.phone && <span className="error-text">{errors.phone}</span>}
            </label>
          </div>
        </section>

        <section className="card">
          <h2 className="card-title">Coupon code</h2>
          <div className="coupon">
            <input
              className="input"
              ref={couponRef}
              aria-label="Coupon code"
              value={couponInput}
              aria-invalid={!!couponError}
              onChange={(e) => {
                setCouponInput(e.target.value)
                setCouponError('')
              }}
              onKeyDown={(e) => e.key === 'Enter' && applyCoupon()}
            />
            <button className="btn-outline" onClick={applyCoupon}>
              Apply
            </button>
          </div>
          {applied && <p className="muted">{applied.message}</p>}
          {couponError && <p className="error-text">{couponError}</p>}
        </section>

        <section className="card summary-card page-end">
          <h2 className="card-title">Order summary</h2>
          {quoteError && (
            <p className="error-text">
              {quoteError.message} {quoteError.field === 'lines' && <Link to="/">Change your basket</Link>}
            </p>
          )}
          {quote ? <Summary quote={quote} /> : <p className="muted">Calculating…</p>}
          <p className="muted">
            {slots && slot ? `Pickup ${pickupDay(slots.isToday, slots.date)} at ${slot.time}, ${slots.branch}.` : lostSlot || 'Choose a pickup time.'}
            {quote?.punchCard && ` Punch card after this order: ${quote.punchCard.after} of ${quote.punchCard.size} drinks.`}
          </p>
          <button className="btn-primary" onClick={placeOrder} disabled={placing || !quote || !!quoteError}>
            {placing ? 'Placing order…' : 'Place order'}
          </button>
        </section>
      </main>
    </>
  )
}

function Summary({ quote }: { quote: Quote }) {
  return (
    <div className="summary">
      {quote.lines.map((line, i) => (
        <div key={i} className="summary-line">
          <div>
            <div>
              {line.quantity} × {line.name} · {line.size}
            </div>
            {line.extras.length > 0 && <div className="muted">{line.extras.map((e) => `+ ${e.name}`).join(', ')}</div>}
          </div>
          <span>{money(line.lineTotal)}</span>
        </div>
      ))}
      <div className="summary-row rule">
        <span>Subtotal</span>
        <span>{money(quote.subtotal)}</span>
      </div>
      {quote.punchDiscount > 0 && (
        <div className="summary-row discount">
          <span>Free drink (punch card)</span>
          <span>−{money(quote.punchDiscount)}</span>
        </div>
      )}
      {quote.couponCode && (
        <div className="summary-row discount">
          <span>Coupon {quote.couponCode}</span>
          <span>−{money(quote.couponDiscount)}</span>
        </div>
      )}
      <div className="summary-row total rule">
        <span>Total</span>
        <span>{money(quote.total)}</span>
      </div>
    </div>
  )
}

function OrderPlaced({ order, onDone }: { order: PlacedOrder; onDone: () => void }) {
  const card = order.quote.punchCard
  return (
    <>
      <TopBar />
      <main className="page">
        <h1 className="page-title">Thank you, {order.name}!</h1>
        <section className="card">
          <h2 className="card-title">Order #{order.orderId} is placed</h2>
          <Summary quote={order.quote} />
          <p className="muted">
            Pick it up {pickupDay(order.isToday, order.pickupDate)} at {order.pickupTime}.
            {card && ` Punch card: ${card.after} of ${card.size} drinks.`}
          </p>
          <button className="btn-primary" onClick={onDone}>
            Start a new order
          </button>
        </section>
      </main>
    </>
  )
}
