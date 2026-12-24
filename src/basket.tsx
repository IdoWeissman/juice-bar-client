import { useEffect, useState, type ReactNode } from 'react'
import { MAX_QUANTITY, type OrderLine } from './api'
import { BasketContext, type Basket, type BasketLine } from './basketContext'

const STORAGE_KEY = 'juice-bar-basket-v2'

function sameChoice(a: OrderLine, b: Omit<OrderLine, 'quantity'>) {
  return (
    a.menuItemId === b.menuItemId &&
    a.size === b.size &&
    [...a.extraIds].sort().join() === [...b.extraIds].sort().join()
  )
}

export function BasketProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ lines: BasketLine[]; phone: string }>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '') as { lines: BasketLine[]; phone: string }
    } catch {
      return { lines: [], phone: '' }
    }
  })

  useEffect(() => sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state)), [state])

  const basket: Basket = {
    ...state,
    add: (item, size, extraIds) =>
      setState((s) => {
        const choice = { menuItemId: item.id!, size, extraIds }
        const same = s.lines.find((l) => sameChoice(l, choice))
        const lines = same
          ? s.lines.map((l) => (l === same ? { ...l, quantity: Math.min(l.quantity + 1, MAX_QUANTITY) } : l))
          : [...s.lines, { ...choice, quantity: 1, id: Math.max(0, ...s.lines.map((l) => l.id)) + 1, name: item.name }]
        return { ...s, lines }
      }),
    update: (lineId, change) =>
      setState((s) => ({ ...s, lines: s.lines.map((l) => (l.id === lineId ? { ...l, ...change } : l)) })),
    remove: (lineId) =>
      setState((s) => {
        const lines = s.lines.filter((l) => l.id !== lineId)
        return { lines, phone: lines.length > 0 ? s.phone : '' } // an emptied basket keeps no one's number
      }),
    setPhone: (phone) => setState((s) => ({ ...s, phone })),
    clear: () => setState({ lines: [], phone: '' }),
  }

  return <BasketContext.Provider value={basket}>{children}</BasketContext.Provider>
}

