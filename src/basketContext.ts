import { createContext, useContext } from 'react'
import type { OrderLine, Size } from './api'

/** The kiosk basket: drink choices only. Every price comes from the server's quote. */
export interface Basket {
  lines: OrderLine[]
  phone: string
  add: (menuItemId: number, size: Size, extraIds: number[]) => void
  update: (index: number, line: OrderLine) => void
  remove: (index: number) => void
  setPhone: (phone: string) => void
  clear: () => void
}

export const BasketContext = createContext<Basket | null>(null)

export function useBasket(): Basket {
  const basket = useContext(BasketContext)
  if (!basket) throw new Error('useBasket must be used inside BasketProvider')
  return basket
}
