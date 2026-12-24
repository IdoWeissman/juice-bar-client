import { useEffect, useState, type ReactNode } from 'react'
import type { OrderLine } from './api'
import { BasketContext, type Basket } from './basketContext'

const STORAGE_KEY = 'juice-bar-basket'

function sameChoice(a: OrderLine, b: Omit<OrderLine, 'quantity'>) {
  return (
    a.menuItemId === b.menuItemId &&
    a.size === b.size &&
    [...a.extraIds].sort().join() === [...b.extraIds].sort().join()
  )
}

export function BasketProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ lines: OrderLine[]; phone: string }>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '') as { lines: OrderLine[]; phone: string }
    } catch {
      return { lines: [], phone: '' }
    }
  })

  useEffect(() => sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state)), [state])

  const basket: Basket = {
    ...state,
    add: (menuItemId, size, extraIds) =>
      setState((s) => {
        const index = s.lines.findIndex((l) => sameChoice(l, { menuItemId, size, extraIds }))
        const lines =
          index >= 0
            ? s.lines.map((l, i) => (i === index ? { ...l, quantity: Math.min(l.quantity + 1, 20) } : l))
            : [...s.lines, { menuItemId, size, extraIds, quantity: 1 }]
        return { ...s, lines }
      }),
    update: (index, line) => setState((s) => ({ ...s, lines: s.lines.map((l, i) => (i === index ? line : l)) })),
    remove: (index) => setState((s) => ({ ...s, lines: s.lines.filter((_, i) => i !== index) })),
    setPhone: (phone) => setState((s) => ({ ...s, phone })),
    clear: () => setState({ lines: [], phone: '' }),
  }

  return <BasketContext.Provider value={basket}>{children}</BasketContext.Provider>
}

