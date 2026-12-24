import { createContext, useContext } from 'react'
import type { MenuItem, OrderLine, Size } from './api'

/** A drink in the basket. The id stays the same while other lines come and go; the name is kept so the
 * kiosk can still say which drink it was after staff take it off the menu. */
export interface BasketLine extends OrderLine {
  id: number
  name: string
}

/** The kiosk basket: drink choices only. Every price comes from the server's quote. */
export interface Basket {
  lines: BasketLine[]
  phone: string
  add: (item: MenuItem, size: Size, extraIds: number[]) => void
  update: (lineId: number, change: Partial<OrderLine>) => void
  remove: (lineId: number) => void
  setPhone: (phone: string) => void
  clear: () => void
}

export const BasketContext = createContext<Basket | null>(null)

export function useBasket(): Basket {
  const basket = useContext(BasketContext)
  if (!basket) throw new Error('useBasket must be used inside BasketProvider')
  return basket
}
