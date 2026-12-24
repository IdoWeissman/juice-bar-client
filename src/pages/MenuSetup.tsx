import { useEffect, useRef, useState, type RefObject } from 'react'
import { Link, useBlocker } from 'react-router'
import { api, ApiError, money, SIZES, type Extra, type Menu, type MenuItem } from '../api'
import TopBar from '../TopBar'
import './MenuSetup.css'

/** Staff screen: edits a local copy of the whole menu; "Save menu" sends it to the API in one request. */
export default function MenuSetup() {
  const [menu, setMenu] = useState<Menu | null>(null)
  const [loadError, setLoadError] = useState('')
  // The item form: which row it edits (null adds a new item). A new version starts it afresh.
  const [form, setForm] = useState<{ index: number | null; startPaid: boolean; version: number }>({
    index: null,
    startPaid: false,
    version: 0,
  })
  const [formNotice, setFormNotice] = useState('')
  const formCard = useRef<HTMLElement>(null)
  const [itemPending, setItemPending] = useState(false)
  const [extraPending, setExtraPending] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [status, setStatus] = useState<{ kind: 'saving' | 'saved' | 'error'; text: string } | null>(null)

  useEffect(() => {
    api.adminMenu().then(setMenu, (e: ApiError) => setLoadError(e.message))
  }, [])

  // Anything a customer wouldn't get if staff left now, saved to the local copy or still half typed.
  const saving = status?.kind === 'saving'
  const unsaved = dirty || itemPending || extraPending
  const leaving = useBlocker(unsaved)
  useEffect(() => {
    if (leaving.state === 'blocked' && !unsaved) leaving.proceed() // asked to leave during a save that then worked
  }, [leaving, unsaved])
  useEffect(() => {
    if (!unsaved) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault() // closing or refreshing: the browser's own warning
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])

  if (!menu) {
    return (
      <>
        <TopBar />
        <main className="page">{loadError ? <p className="error-text">{loadError}</p> : <p className="muted">Loading…</p>}</main>
      </>
    )
  }

  const change = (next: Partial<Menu>) => {
    setMenu({ ...menu, ...next })
    setDirty(true)
    setStatus(null)
  }
  const setItem = (index: number, item: MenuItem) => change({ items: menu.items.map((it, i) => (i === index ? item : it)) })
  const setExtra = (index: number, extra: Extra) =>
    change({ extras: menu.extras.map((ex, i) => (i === index ? extra : ex)) })

  const openForm = (index: number | null, startPaid = false) => {
    setForm((f) => ({ index, startPaid, version: f.version + 1 }))
    setFormNotice('')
  }

  /** Opens a row in the form, unless that would throw away something typed there. */
  const editItem = (index: number, startPaid = false) => {
    if (!itemPending) return openForm(index, startPaid)
    setFormNotice('Finish or cancel this item before editing another one.')
    formCard.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const save = async () => {
    const pending = itemPending ? 'item' : extraPending ? 'extra' : null
    if (pending) {
      setStatus({ kind: 'error', text: `Not saved yet: finish or cancel the ${pending} you are editing first.` })
      return
    }
    setStatus({ kind: 'saving', text: 'Saving…' })
    try {
      setMenu(await api.saveMenu(menu))
      setDirty(false)
      openForm(null)
      setStatus({ kind: 'saved', text: 'Menu saved.' })
    } catch (e) {
      setStatus({ kind: 'error', text: (e as ApiError).message })
    }
  }

  return (
    <>
      <TopBar>
        <Link to="/">Open kiosk</Link>
      </TopBar>
      <main className="page">
        <div>
          <h1 className="page-title">Menu setup</h1>
          <p className="muted">Define what the kiosk sells: items, prices per size, extras and what is free.</p>
        </div>

        {/* Locked while saving: the saved menu replaces this copy, and anything typed meanwhile would be lost. */}
        <fieldset className="setup-fields" disabled={saving}>
          <section className="card">
            <h2 className="card-title">Menu items</h2>
            <div className="setup-table items-table" role="table">
              <div className="setup-row setup-head" role="row">
                <span className="c-name">Item</span>
                <span className="c-cat">Category</span>
                {SIZES.map((s) => (
                  <span key={s} className={`c-${s}`}>{s}</span>
                ))}
                <span className="c-free">Free</span>
                <span className="c-on">On menu</span>
                <span className="c-edit">Edit</span>
              </div>
              {menu.items.map((item, i) => (
                <div key={item.id ?? `new-${i}`} className={`setup-row${form.index === i ? ' is-editing' : ''}`} role="row">
                  <span className="c-name strong">{item.name}</span>
                  <span className="c-cat">{item.category}</span>
                  {SIZES.map((s) => (
                    <span key={s} className={`c-${s}`}>
                      <span className="size-label">{s} </span>
                      {item.isFree ? 'Free' : money(item[`price${s}`] ?? 0)}
                    </span>
                  ))}
                  <label className="c-free">
                    <span className="mobile-label">Free</span>
                    <input
                      type="checkbox"
                      checked={item.isFree}
                      disabled={form.index === i}
                      onChange={(e) =>
                        e.target.checked || hasAllPrices(item)
                          ? setItem(i, { ...item, isFree: e.target.checked })
                          : editItem(i, true) // a paid item needs prices: enter them in the form
                      }
                      aria-label={`${item.name} is free`}
                    />
                  </label>
                  <label className="c-on">
                    <span className="mobile-label">On menu</span>
                    <input
                      type="checkbox"
                      checked={item.onMenu}
                      onChange={(e) => setItem(i, { ...item, onMenu: e.target.checked })}
                      aria-label={`${item.name} is on the menu`}
                    />
                  </label>
                  <span className="c-edit">
                    <button className="link-btn" onClick={() => editItem(i)}>
                      Edit
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </section>

          <ItemForm
            key={form.version}
            card={formCard}
            categories={menu.categories}
            editing={form.index === null ? null : menu.items[form.index]}
            startPaid={form.startPaid}
            notice={itemPending ? formNotice : ''}
            onSubmit={(item) => {
              if (form.index === null) change({ items: [...menu.items, item] })
              else setItem(form.index, item)
              openForm(null)
            }}
            onRemove={() => {
              change({ items: menu.items.filter((_, i) => i !== form.index) })
              openForm(null)
            }}
            onCancel={() => openForm(null)}
            onPending={setItemPending}
          />

          <ExtrasCard extras={menu.extras} onChange={(extras) => change({ extras })} setExtra={setExtra} onPending={setExtraPending} />

          <section className="card">
            <h2 className="card-title">Punch card</h2>
            <label className="punch-field">
              Drinks to collect before one is free
              <input
                className="input small punch-input"
                type="number"
                min={2}
                max={100}
                value={menu.punchCardSize || ''} // empty while typing; the API rejects 0
                onChange={(e) => change({ punchCardSize: Number(e.target.value) })}
              />
            </label>
          </section>
        </fieldset>

        <div className="action-bar page-end">
          <span className={status?.kind === 'error' ? 'error-text' : 'muted'} role="status">
            {status?.text ?? (dirty ? 'You have unsaved changes.' : 'Changes appear on the kiosk after saving.')}
          </span>
          <button className="btn-primary" onClick={save} disabled={saving}>
            Save menu
          </button>
        </div>
      </main>
      {leaving.state === 'blocked' && !saving && unsaved && <LeaveDialog onStay={leaving.reset} onLeave={leaving.proceed} />}
    </>
  )
}

function LeaveDialog({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  return (
    <dialog className="card leave-dialog" ref={dialog} aria-labelledby="leave-title" onClose={onStay}>
      <h2 className="card-title" id="leave-title">
        You have unsaved changes
      </h2>
      <p>If you leave now, they will be lost and the kiosk keeps the menu as it was.</p>
      <div className="form-actions">
        <button className="btn-outline" onClick={onStay}>
          Keep editing
        </button>
        <button className="link-btn danger" onClick={onLeave}>
          Leave without saving
        </button>
      </div>
    </dialog>
  )
}

function hasAllPrices(item: MenuItem) {
  return item.priceS !== null && item.priceM !== null && item.priceL !== null
}

function priceOrNull(text: string): number | null {
  const value = Number(text)
  return text.trim() === '' || !Number.isFinite(value) || value <= 0 ? null : Math.round(value * 100) / 100
}

/** "Add an item" from the design; also edits an existing item when one is chosen with Edit. */
function ItemForm(props: {
  card: RefObject<HTMLElement | null>
  categories: string[]
  editing: MenuItem | null
  startPaid: boolean
  notice: string
  onSubmit: (item: MenuItem) => void
  onRemove: () => void
  onCancel: () => void
  onPending: (pending: boolean) => void
}) {
  const { card, editing, onPending } = props
  const [name, setName] = useState(editing?.name ?? '')
  const [category, setCategory] = useState(editing?.category ?? props.categories[0])
  const [description, setDescription] = useState(editing?.description ?? '')
  const [prices, setPrices] = useState<Record<string, string>>({
    S: editing?.priceS?.toString() ?? '',
    M: editing?.priceM?.toString() ?? '',
    L: editing?.priceL?.toString() ?? '',
  })
  const [isFree, setIsFree] = useState(editing !== null && editing.isFree && !props.startPaid)
  const [error, setError] = useState('')

  // Pending means something here would be lost: a new item with anything filled in, or an edit that changed something.
  const [untouched] = useState({ name, category: editing ? category : null, description, prices, isFree: editing?.isFree ?? false })
  const pending =
    JSON.stringify({ name, category: editing ? category : null, description, prices, isFree }) !== JSON.stringify(untouched)
  useEffect(() => onPending(pending), [pending, onPending])

  useEffect(() => {
    if (editing) card.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [editing, card])

  const submit = () => {
    const [priceS, priceM, priceL] = SIZES.map((s) => priceOrNull(prices[s]))
    if (!name.trim()) return setError('Enter an item name.')
    if (!isFree && (priceS === null || priceM === null || priceL === null))
      return setError('Enter a price above 0 for S, M and L, or mark the item free.')
    props.onSubmit({
      id: editing?.id ?? null,
      name: name.trim(),
      category,
      description: description.trim(),
      priceS,
      priceM,
      priceL,
      isFree,
      onMenu: editing?.onMenu ?? true,
    })
  }

  return (
    <section className="card" ref={card}>
      <h2 className="card-title">{editing ? `Edit ${editing.name}` : 'Add an item'}</h2>
      <div className="form-grid three">
        <label className="field">
          Item name
          <input className="input" placeholder="Mango Lassi" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          Category
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            {props.categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Description
          <input
            className="input"
            placeholder="Mango, yoghurt and cardamom."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
      </div>
      <div className="form-grid prices">
        {SIZES.map((s, i) => (
          <label key={s} className="field">
            Price {s} (₪)
            <input
              className="input"
              type="number"
              min={0}
              step="0.5"
              inputMode="decimal"
              placeholder={String(20 + i * 5)}
              value={isFree ? '' : prices[s]}
              disabled={isFree}
              onChange={(e) => setPrices({ ...prices, [s]: e.target.value })}
            />
          </label>
        ))}
        <label className="check-label">
          <input type="checkbox" checked={isFree} onChange={(e) => setIsFree(e.target.checked)} />
          This item is free
        </label>
      </div>
      {(error || props.notice) && <p className="error-text">{error || props.notice}</p>}
      <div className="form-actions">
        <button className="btn-outline" onClick={submit}>
          {editing ? 'Update item' : 'Add item'}
        </button>
        {(editing || pending) && (
          <button className="link-btn" onClick={props.onCancel}>
            Cancel
          </button>
        )}
        {editing && (
          <button className="link-btn danger" onClick={props.onRemove}>
            Remove item
          </button>
        )}
      </div>
    </section>
  )
}

function ExtrasCard(props: {
  extras: Extra[]
  onChange: (extras: Extra[]) => void
  setExtra: (i: number, e: Extra) => void
  onPending: (pending: boolean) => void
}) {
  const { onPending } = props
  const [editing, setEditing] = useState<number | null>(null)
  const [draft, setDraft] = useState({ name: '', price: '', isFree: false })
  const [error, setError] = useState('')

  const pending = editing !== null || draft.isFree || draft.name.trim() !== '' || draft.price.trim() !== ''
  useEffect(() => onPending(pending), [pending, onPending])

  const startEdit = (i: number, isFree = props.extras[i].isFree) => {
    if (pending) return setError('Add the new extra or clear it before editing another one.')
    const extra = props.extras[i]
    setEditing(i)
    setDraft({ name: extra.name, price: extra.price?.toString() ?? '', isFree })
    setError('')
  }

  const stopEdit = () => {
    setEditing(null)
    setDraft({ name: '', price: '', isFree: false })
    setError('')
  }

  const commit = () => {
    const price = priceOrNull(draft.price)
    if (!draft.name.trim()) return setError('Enter an extra name.')
    if (!draft.isFree && price === null) return setError('Enter a price above 0, or mark the extra free.')
    const extra: Extra = {
      id: editing === null ? null : props.extras[editing].id,
      name: draft.name.trim(),
      price: draft.isFree ? null : price,
      isFree: draft.isFree,
    }
    if (editing === null) props.onChange([...props.extras, extra])
    else props.setExtra(editing, extra)
    stopEdit()
  }

  const draftCells = (
    <>
      <input
        className="input small c-name"
        placeholder="Extra name"
        aria-label="Extra name"
        value={draft.name}
        onChange={(e) => setDraft({ ...draft, name: e.target.value })}
      />
      <input
        className="input small c-price"
        type="number"
        min={0}
        step="0.5"
        placeholder="Price (₪)"
        aria-label="Extra price"
        value={draft.isFree ? '' : draft.price}
        disabled={draft.isFree}
        onChange={(e) => setDraft({ ...draft, price: e.target.value })}
      />
      <label className="c-free">
        <span className="mobile-label">Free</span>
        <input
          type="checkbox"
          aria-label="Extra is free"
          checked={draft.isFree}
          onChange={(e) => setDraft({ ...draft, isFree: e.target.checked })}
        />
      </label>
    </>
  )

  return (
    <section className="card">
      <h2 className="card-title">Extras</h2>
      <div className="setup-table extras-table" role="table">
        <div className="setup-row setup-head" role="row">
          <span className="c-name">Extra</span>
          <span className="c-price">Price</span>
          <span className="c-free">Free</span>
          <span className="c-edit" />
        </div>
        {props.extras.map((extra, i) =>
          editing === i ? (
            <div key={extra.id ?? `new-${i}`} className="setup-row is-editing" role="row">
              {draftCells}
              <span className="c-edit row-actions">
                <button className="link-btn" onClick={commit}>
                  Done
                </button>
                <button className="link-btn" onClick={stopEdit}>
                  Cancel
                </button>
                <button
                  className="link-btn danger"
                  onClick={() => {
                    props.onChange(props.extras.filter((_, j) => j !== i))
                    stopEdit()
                  }}
                >
                  Remove
                </button>
              </span>
            </div>
          ) : (
            <div key={extra.id ?? `new-${i}`} className="setup-row" role="row">
              <span className="c-name strong">{extra.name}</span>
              <span className="c-price">{extra.isFree ? 'Free' : money(extra.price ?? 0)}</span>
              <label className="c-free">
                <span className="mobile-label">Free</span>
                <input
                  type="checkbox"
                  checked={extra.isFree}
                  disabled={editing !== null}
                  aria-label={`${extra.name} is free`}
                  onChange={(e) =>
                    e.target.checked || extra.price !== null
                      ? props.setExtra(i, { ...extra, isFree: e.target.checked })
                      : startEdit(i, false) // a paid extra needs a price: enter it in the row
                  }
                />
              </label>
              <span className="c-edit">
                <button className="link-btn" onClick={() => startEdit(i)} disabled={editing !== null}>
                  Edit
                </button>
              </span>
            </div>
          ),
        )}
        {editing === null && (
          <div className="setup-row add-row" role="row">
            {draftCells}
            <span className="c-edit">
              <button className="btn-outline small" onClick={commit}>
                Add extra
              </button>
            </span>
          </div>
        )}
      </div>
      {error && <p className="error-text">{error}</p>}
    </section>
  )
}
