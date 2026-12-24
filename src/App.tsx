import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { BasketProvider } from './basket'
import Checkout from './pages/Checkout'
import KioskMenu from './pages/KioskMenu'
import MenuSetup from './pages/MenuSetup'

/** Each screen starts at the top, not where the previous one was scrolled to. */
function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <BasketProvider>
        <Routes>
          <Route path="/" element={<KioskMenu />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/setup" element={<MenuSetup />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BasketProvider>
    </BrowserRouter>
  )
}
