import { useEffect } from 'react'
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation } from 'react-router'
import { BasketProvider } from './basket'
import Checkout from './pages/Checkout'
import KioskMenu from './pages/KioskMenu'
import MenuSetup from './pages/MenuSetup'

/** Each screen starts at the top, not where the previous one was scrolled to. */
function Screen() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return <Outlet />
}

const router = createBrowserRouter([
  {
    element: <Screen />,
    children: [
      { path: '/', element: <KioskMenu /> },
      { path: '/checkout', element: <Checkout /> },
      { path: '/setup', element: <MenuSetup /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

export default function App() {
  return (
    <BasketProvider>
      <RouterProvider router={router} />
    </BasketProvider>
  )
}
