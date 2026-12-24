import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Menu, MenuItem, OrderLine } from '../api'
import { BasketProvider } from '../basket'
import Checkout from './Checkout'
import KioskMenu from './KioskMenu'

// The kiosk and checkout screens run for real; only HTTP and the clock are faked.
const drink = (id: number, name: string, priceM: number): MenuItem => ({
  id, name, category: 'Juice', description: '', priceS: 10, priceM, priceL: 40, isFree: false, onMenu: true,
})

let menu: Menu
let online: boolean
let slots: { id: number; time: string; remaining: number }[]
let orders: { couponCode?: string }[]

const priceOf = (line: OrderLine) => line.quantity * menu.items.find((i) => i.id === line.menuItemId)!.priceM!

function answer(url: string, body: { lines: OrderLine[]; couponCode?: string }) {
  if (url === '/api/menu') return Response.json(menu)
  if (url === '/api/slots')
    return Response.json({ date: '2026-12-25', isToday: false, branch: 'Ramat Gan', slots })
  if (body.couponCode && body.couponCode !== 'FRESH10')
    return Response.json({ code: 'coupon_invalid', message: `${body.couponCode} isn't a valid coupon code.`, field: 'couponCode' }, { status: 400 })
  const subtotal = body.lines.reduce((sum, line) => sum + priceOf(line), 0)
  const couponDiscount = body.couponCode ? subtotal / 10 : 0
  const quote = {
    lines: body.lines.map((line) => ({ ...line, name: 'Drink', extras: [], lineTotal: priceOf(line) })),
    subtotal, punchDiscount: 0, couponCode: body.couponCode ?? null, couponPercent: body.couponCode ? 10 : null,
    couponDiscount, total: subtotal - couponDiscount, punchCard: null,
  }
  if (url === '/api/orders/quote') return Response.json(quote)
  orders.push(body)
  return Response.json({ orderId: 1, pickupDate: '2026-12-25', isToday: false, pickupTime: '08:00', name: 'Noa', quote }, { status: 201 })
}

beforeEach(() => {
  vi.useFakeTimers()
  sessionStorage.clear()
  Element.prototype.scrollIntoView = () => {} // not in jsdom
  menu = { categories: ['Juice'], items: [drink(1, 'Green Boost', 24), drink(2, 'Berry Blast', 26)], extras: [], punchCardSize: 10 }
  slots = [{ id: 7, time: '08:00', remaining: 5 }]
  online = true
  orders = []
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (!online) throw new TypeError('Failed to fetch')
    return answer(url, JSON.parse((init?.body as string) ?? '{}'))
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const click = async (element: HTMLElement) => {
  fireEvent.click(element)
  await wait(300) // the basket is priced 200 ms after a change
}
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const add = (name: string) =>
  click(within(screen.getByRole('heading', { name }).closest('article')!).getByRole('button', { name: 'Add to basket' }))
const basket = () => within(screen.getByRole('heading', { name: 'Your basket' }).closest('section')!)
const basketLine = (name: string) => within(basket().getByText(`${name} · M`).closest<HTMLElement>('.basket-line')!)

async function openKiosk() {
  render(
    <MemoryRouter>
      <BasketProvider>
        <Routes>
          <Route path="/" element={<KioskMenu />} />
          <Route path="/checkout" element={<Checkout />} />
        </Routes>
      </BasketProvider>
    </MemoryRouter>,
  )
  await wait(0)
}

async function fillCheckout(coupon: string) {
  await openKiosk()
  await add('Green Boost')
  await click(button('Pickup time'))
  await click(screen.getByRole('radio', { name: /08:00/ }))
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Noa' } })
  fireEvent.change(screen.getByLabelText('Mobile phone'), { target: { value: '0505550142' } })
  fireEvent.change(screen.getByLabelText('Coupon code'), { target: { value: coupon } })
  await wait(300)
}

test('an open kiosk picks up a new price and marks a drink that left the menu', async () => {
  await openKiosk()
  await add('Green Boost')
  await add('Berry Blast')
  basket().getByText('₪50')

  menu = { ...menu, items: [drink(2, 'Berry Blast', 30)] }
  await wait(15_000) // the next menu check
  await wait(300)

  expect(screen.queryByRole('heading', { name: 'Green Boost' })).toBeNull()
  basketLine('Green Boost').getByText('No longer on the menu. Remove it to continue.')
  basketLine('Berry Blast').getByText('₪30')
  expect(button('Pickup time').disabled).toBe(true)

  await click(basketLine('Green Boost').getByRole('button', { name: 'Remove' }))
  expect(button('Pickup time').disabled).toBe(false)
})

test('the basket is priced again by itself once the server can be reached', async () => {
  await openKiosk()
  online = false
  await add('Green Boost')
  basket().getByText(/Cannot reach the server/)
  expect(button('Pickup time').disabled).toBe(true)

  online = true
  await wait(3_000) // the next try
  await wait(300)
  expect(basket().queryByText(/Cannot reach the server/)).toBeNull()
  expect(button('Pickup time').disabled).toBe(false)
})

test('removing a line with "One less" leaves the editor on the drink it was opened for', async () => {
  menu.items.push(drink(3, 'Citrus Mint', 23))
  await openKiosk()
  for (const name of ['Green Boost', 'Berry Blast', 'Citrus Mint']) await add(name)

  await click(basketLine('Berry Blast').getByRole('button', { name: 'Edit' }))
  await click(basketLine('Green Boost').getByRole('button', { name: 'One less' }))

  basketLine('Berry Blast').getByRole('button', { name: 'Done' })
  basketLine('Citrus Mint').getByRole('button', { name: 'Edit' })
})

test('a coupon that was typed but not applied counts, and the confirmation names the day', async () => {
  await fillCheckout('fresh10')
  await click(button('Place order'))

  expect(orders).toEqual([expect.objectContaining({ couponCode: 'FRESH10' })])
  screen.getByText('₪21.60')
  screen.getByText(/Pick it up Friday 25 December at 08:00\./)
})

test('a wrong coupon that was typed but not applied stops the order', async () => {
  await fillCheckout('FRESH99')
  await click(button('Place order'))

  expect(orders).toEqual([])
  screen.getByText("FRESH99 isn't a valid coupon code.")
})

test('checkout names the branch, as in the design', async () => {
  await fillCheckout('')
  screen.getByRole('heading', { name: 'Pickup time · Ramat Gan' })
  screen.getByText(/Pickup Friday 25 December at 08:00, Ramat Gan\./)
})

test('a chosen pickup time that fills up is let go of, with an error, before the order is placed', async () => {
  slots.push({ id: 8, time: '08:10', remaining: 5 })
  await fillCheckout('')
  slots = [{ ...slots[0], remaining: 0 }, slots[1]]
  await wait(30_000) // the next check of the pickup times

  expect(screen.getByRole('alert').textContent).toBe('08:00 just filled up. Please choose another pickup time.')
  expect(screen.getByRole('radio', { name: /08:00/ }).getAttribute('aria-checked')).toBe('false')
  await click(button('Place order'))
  expect(orders).toEqual([])

  await click(screen.getByRole('radio', { name: /08:10/ }))
  expect(screen.queryByRole('alert')).toBeNull()
  await click(button('Place order'))
  expect(orders).toEqual([expect.objectContaining({ slotId: 8 })])
})

test('a chosen pickup time that has started is let go of too', async () => {
  await fillCheckout('')
  slots = [{ id: 8, time: '08:10', remaining: 5 }]
  await wait(30_000)
  expect(screen.getByRole('alert').textContent).toBe('08:00 has already passed. Please choose another pickup time.')
})
