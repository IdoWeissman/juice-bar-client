import type { ReactNode } from 'react'

export default function TopBar({ children }: { children?: ReactNode }) {
  return (
    <header className="topbar">
      <span className="topbar-brand">Juice Bar</span>
      <nav>{children}</nav>
    </header>
  )
}
