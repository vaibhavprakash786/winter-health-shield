import { HeartPulse, Menu, Phone } from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useDemo } from '../DemoProvider'
import { EnvironmentalProvider } from '../context/EnvironmentalProvider'
import { useEffect, useRef, useState } from 'react'

export default function AppLayout({ routes }: { routes: typeof import("../App").routes }) {
  const { session, logout } = useDemo()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => { window.scrollTo(0, 0) }, [location])
  return (
    <div className="app-shell" onKeyDown={event => {
      if (open && event.key === 'Escape') {
        setOpen(false)
        toggle.current?.focus()
      }
    }}>
      <a href="#content" className="sr-only focus:not-sr-only focus:bg-white">Skip to content</a>
      <header className="sticky top-0 z-20 border-b border-blue-100 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 p-3 sm:p-5">
          <span className="flex items-center gap-2 text-xl font-bold">
            <HeartPulse className="text-pine" size={32} aria-hidden />Winter Heart Shield
          </span>
          <button ref={toggle} aria-expanded={open} aria-controls="app-links"
            className="control px-1 lg:hidden" onClick={() => {
              if (!open) window.scrollTo(0, 0)
              setOpen(!open)
            }}>
            <Menu size={20} aria-hidden />Menu
          </button>
          <a className="control bg-emergency text-white max-sm:w-full max-sm:justify-center" href="tel:112">
            <Phone size={20} aria-hidden /> India emergency · 112
          </a>
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-start gap-6 p-4 sm:p-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <nav aria-label="Main" id="app-links" onClick={event => {
          if ((event.target as Element).closest('a')) setOpen(false)
        }}
          className={`panel space-y-1 p-3! lg:sticky lg:top-28 lg:block ${open ? 'block' : 'hidden'}`}>
          {routes.filter(route => !route.public).map(({ path, title, icon: Icon }) => (
            <NavLink end className="control nav-item" key={path} to={path}>
              <Icon size={22} aria-hidden />{title}
            </NavLink>
          ))}
          <div className="mt-3 border-t border-blue-100 pt-3">
            {session ? <>
              <button className="control text-ocean underline" onClick={logout}>Log out of demo</button>
              <details>
                <summary className="cursor-pointer px-4 py-3 text-base">Switch demo account</summary>
                <NavLink className="control text-ocean" to="/login">Log in</NavLink>
              </details>
            </> : routes.filter(route => route.public).map(route =>
              <NavLink key={route.path} className="control text-ocean" to={route.path}>{route.title}</NavLink>)}
          </div>
        </nav>
        <main id="content" tabIndex={-1} className="min-w-0">
          <EnvironmentalProvider key={session?.email}><Outlet /></EnvironmentalProvider>
        </main>
      </div>
    </div>
  )
}
