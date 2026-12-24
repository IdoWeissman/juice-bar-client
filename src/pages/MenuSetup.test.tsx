import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Menu, MenuItem } from '../api'
import MenuSetup from './MenuSetup'

// The screen runs for real; only HTTP is faked. The fake keeps the saved menu like the API does:
// PUT replaces the menu, new rows get ids, free rows lose their prices.
let saved: Menu
let saveReply: Promise<void> // a save is answered once this resolves

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {} // not in jsdom
  HTMLDialogElement.prototype.showModal = function () { this.open = true } // nor this
  saved = {
    categories: ['Juice', 'Smoothie', 'Protein shake'],
    items: [
      { id: 1, name: 'Green Boost', category: 'Juice', description: '', priceS: 19, priceM: 24, priceL: 29, isFree: false, onMenu: true },
      { id: 2, name: 'Water cup', category: 'Juice', description: '', priceS: null, priceM: null, priceL: null, isFree: true, onMenu: false },
    ],
    extras: [
      { id: 1, name: 'Ginger', price: 3, isFree: false },
      { id: 2, name: 'Ice', price: null, isFree: true },
    ],
    punchCardSize: 10,
  }
  saveReply = Promise.resolve()
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url !== '/api/admin/menu') throw new Error(`Unexpected request: ${url}`)
    if (init?.method === 'PUT') {
      await saveReply
      const menu = JSON.parse(init.body as string) as Menu
      saved = {
        categories: saved.categories,
        items: menu.items.map((item, i) => ({
          ...item,
          id: item.id ?? 100 + i,
          ...(item.isFree && { priceS: null, priceM: null, priceL: null }),
        })),
        extras: menu.extras.map((extra, i) => ({ ...extra, id: extra.id ?? 100 + i, price: extra.isFree ? null : extra.price })),
        punchCardSize: menu.punchCardSize,
      }
    }
    return Response.json(saved)
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function openMenuSetup() {
  const router = createMemoryRouter(
    [{ path: '/setup', element: <MenuSetup /> }, { path: '/', element: <p>The kiosk</p> }],
    { initialEntries: ['/setup'] },
  )
  render(<RouterProvider router={router} />)
  await screen.findByText('Green Boost')
  return userEvent.setup()
}

const button = (name: string) => screen.getByRole('button', { name })
const savedItem = (name: string) => saved.items.find((i) => i.name === name) as MenuItem

test('staff turn a free item into a paid one by unticking Free and entering prices', async () => {
  const user = await openMenuSetup()

  await user.click(screen.getByLabelText('Water cup is free'))
  await user.type(screen.getByLabelText('Price S (₪)'), '2')
  await user.type(screen.getByLabelText('Price M (₪)'), '3')
  await user.type(screen.getByLabelText('Price L (₪)'), '4')
  await user.click(button('Update item'))
  await user.click(button('Save menu'))

  await screen.findByText('Menu saved.')
  expect(savedItem('Water cup')).toMatchObject({ isFree: false, priceS: 2, priceM: 3, priceL: 4 })
})

test('staff cancel an extra edit and the saved extra stays as it was', async () => {
  const user = await openMenuSetup()

  await user.click(within(screen.getByText('Ginger').closest('[role=row]') as HTMLElement).getByRole('button', { name: 'Edit' }))
  await user.clear(screen.getByLabelText('Extra price'))
  await user.type(screen.getByLabelText('Extra price'), '99')
  await user.click(button('Cancel'))
  await user.click(button('Save menu'))

  await screen.findByText('Menu saved.')
  expect(saved.extras[0]).toEqual({ id: 1, name: 'Ginger', price: 3, isFree: false })
})

test('staff clear the punch card number and type a new one', async () => {
  const user = await openMenuSetup()
  const size = screen.getByLabelText<HTMLInputElement>('Drinks to collect before one is free')

  await user.clear(size)
  expect(size.value).toBe('')
  await user.type(size, '12')
  await user.click(button('Save menu'))

  await screen.findByText('Menu saved.')
  expect(saved.punchCardSize).toBe(12)
})

test("an item's Free tick in the table is locked while its form is open, so the form cannot undo it", async () => {
  const user = await openMenuSetup()
  const free = () => screen.getByLabelText<HTMLInputElement>('Green Boost is free')

  await user.click(within(screen.getByText('Green Boost').closest('[role=row]') as HTMLElement).getByRole('button', { name: 'Edit' }))
  expect(free().disabled).toBe(true)

  await user.click(screen.getByLabelText('This item is free'))
  await user.click(button('Update item'))
  expect(free().disabled).toBe(false)
  expect(free().checked).toBe(true)
})

const editRow = (name: string) =>
  within(screen.getByText(name).closest('[role=row]') as HTMLElement).getByRole('button', { name: 'Edit' })

test('opening another row keeps a half-edited item, and Cancel lets go of it', async () => {
  const user = await openMenuSetup()
  const name = () => screen.getByLabelText<HTMLInputElement>('Item name')

  await user.click(editRow('Green Boost'))
  await user.type(name(), ' XL')
  await user.click(editRow('Water cup'))
  expect(name().value).toBe('Green Boost XL')
  screen.getByText('Finish or cancel this item before editing another one.')

  await user.click(button('Cancel'))
  await user.click(editRow('Water cup'))
  expect(name().value).toBe('Water cup')
})

test('a half-typed new extra survives a click on Edit', async () => {
  const user = await openMenuSetup()

  await user.type(screen.getByLabelText('Extra name'), 'Chia')
  await user.click(editRow('Ginger'))

  expect(screen.getByLabelText<HTMLInputElement>('Extra name').value).toBe('Chia')
})

test('leaving with an unsaved change asks first: staff can keep editing or leave without saving', async () => {
  const user = await openMenuSetup()
  await user.click(screen.getByLabelText('Green Boost is on the menu'))

  await user.click(screen.getByRole('link', { name: 'Open kiosk' }))
  await user.click(button('Keep editing'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByLabelText<HTMLInputElement>('Green Boost is on the menu').checked).toBe(false)

  await user.click(screen.getByRole('link', { name: 'Open kiosk' }))
  await user.click(button('Leave without saving'))
  await screen.findByText('The kiosk')
  expect(savedItem('Green Boost').onMenu).toBe(true)
})

test('leaving with a half-typed item asks first', async () => {
  const user = await openMenuSetup()
  await user.type(screen.getByLabelText('Item name'), 'Mango')
  await user.click(screen.getByRole('link', { name: 'Open kiosk' }))
  screen.getByRole('dialog', { name: 'You have unsaved changes' })
})

test('after a save, leaving asks nothing', async () => {
  const user = await openMenuSetup()
  await user.click(screen.getByLabelText('Green Boost is on the menu'))
  await user.click(button('Save menu'))
  await screen.findByText('Menu saved.')
  await user.click(screen.getByRole('link', { name: 'Open kiosk' }))
  await screen.findByText('The kiosk')
})

test('nothing can be typed while the menu is saving, and leaving waits for the save', async () => {
  let reply = () => {}
  saveReply = new Promise((resolve) => (reply = resolve))
  const user = await openMenuSetup()
  await user.click(screen.getByLabelText('Green Boost is on the menu'))
  await user.click(button('Save menu'))

  await user.click(screen.getByLabelText('Water cup is on the menu'))
  await user.type(screen.getByLabelText('Item name'), 'Mango')
  expect(screen.getByLabelText<HTMLInputElement>('Water cup is on the menu').checked).toBe(false)
  expect(screen.getByLabelText<HTMLInputElement>('Item name').value).toBe('')

  await user.click(screen.getByRole('link', { name: 'Open kiosk' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByText('The kiosk')).toBeNull()

  reply()
  await screen.findByText('The kiosk')
  expect(savedItem('Green Boost').onMenu).toBe(false)
})
