// Typed calls to the Juice Bar Web API. Vite proxies /api to the server in development.

export type Size = 'S' | 'M' | 'L'
export const SIZES: Size[] = ['S', 'M', 'L']

/** The most of one drink in a basket line; the server enforces the same limit. */
export const MAX_QUANTITY = 20

export interface MenuItem {
  id: number | null
  name: string
  category: string
  description: string
  priceS: number | null
  priceM: number | null
  priceL: number | null
  isFree: boolean
  onMenu: boolean
}

export interface Extra {
  id: number | null
  name: string
  price: number | null
  isFree: boolean
}

export interface Menu {
  categories: string[]
  items: MenuItem[]
  extras: Extra[]
  punchCardSize: number
}

export interface OrderLine {
  menuItemId: number
  size: Size
  quantity: number
  extraIds: number[]
}

export interface PricedLine {
  menuItemId: number
  name: string
  size: Size
  quantity: number
  unitPrice: number
  extras: { id: number; name: string; price: number }[]
  extrasPrice: number
  lineTotal: number
  freeUnits: number
}

export interface Quote {
  lines: PricedLine[]
  subtotal: number
  punchDiscount: number
  couponCode: string | null
  couponPercent: number | null
  couponDiscount: number
  total: number
  punchCard: { before: number; after: number; size: number; freeDrinks: number } | null
}

export interface Slot {
  id: number
  time: string
  remaining: number
}

export interface SlotsResponse {
  branch: string
  date: string
  isToday: boolean
  slots: Slot[]
}

export interface PlacedOrder {
  orderId: number
  pickupDate: string
  isToday: boolean
  pickupTime: string
  name: string
  quote: Quote
}

/** An error the API returned: { code, message, field }. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly field: string | null

  constructor(status: number, code: string, message: string, field: string | null) {
    super(message)
    this.status = status
    this.code = code
    this.field = field
  }

  /** The request itself was fine (no connection, or the server is down), so the same one may work later. */
  get isTemporary() {
    return this.status === 0 || this.status >= 500
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'network', 'Cannot reach the server. Please try again.', null)
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(response.status, data?.code ?? 'error', data?.message ?? 'Something went wrong.', data?.field ?? null)
  }
  return data as T
}

/** Only the customer's choices are sent, never the names the basket keeps for display. */
function choices(lines: OrderLine[]): OrderLine[] {
  return lines.map(({ menuItemId, size, quantity, extraIds }) => ({ menuItemId, size, quantity, extraIds }))
}

export const api = {
  menu: () => request<Menu>('GET', '/menu'),
  adminMenu: () => request<Menu>('GET', '/admin/menu'),
  saveMenu: (menu: Pick<Menu, 'items' | 'extras' | 'punchCardSize'>) => request<Menu>('PUT', '/admin/menu', menu),
  slots: () => request<SlotsResponse>('GET', '/slots'),
  quote: (body: { lines: OrderLine[]; phone?: string; couponCode?: string }) =>
    request<Quote>('POST', '/orders/quote', { ...body, lines: choices(body.lines) }),
  placeOrder: (body: { lines: OrderLine[]; name: string; phone: string; couponCode?: string; slotId: number }) =>
    request<PlacedOrder>('POST', '/orders', { ...body, lines: choices(body.lines) }),
}

/** ₪85 for whole amounts, ₪76.50 otherwise, as in the designs. */
export function money(amount: number): string {
  return `₪${Number.isInteger(amount) ? amount : amount.toFixed(2)}`
}

/** "today", or the day as "Friday 25 December". The server decides what today is. */
export function pickupDay(isToday: boolean, date: string): string {
  if (isToday) return 'today'
  return new Date(`${date}T00:00`)
    .toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
    .replace(',', '')
}

/** True once the phone has enough digits to be worth sending (the server does the real check). As on the
 * server, a country code counts as the 0 it stands for, so a half-typed +972 number is not sent early. */
export function phoneLooksComplete(phone: string): boolean {
  const digits = phone.replace(/\D/g, '').replace(/^00/, '').replace(/^9720*/, '0')
  return digits.length >= 9
}
