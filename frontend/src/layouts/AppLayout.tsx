import { HeartPulse, Phone } from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useDemo } from '../DemoProvider'
import { useEffect } from 'react'

export default function AppLayout({ routes }: { routes: typeof import("../App").routes }) {
  const { session, logout } = useDemo()
  const location = useLocation()
  useEffect(() => window.scrollTo(0, 0), [location])
  return (
    <>
      <a href="#content" className="sr-only focus:not-sr-only focus:bg-white">Skip to content</a>
      <header className="border-b border-blue-100 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 p-5">
          <span className="flex items-center gap-3 text-2xl font-bold">
            <HeartPulse className="text-pine" size={32} aria-hidden />Winter Heart Shield
          </span>
          {session && <button className="control text-ocean underline" onClick={logout}>Log out of demo</button>}
          <a className="control bg-emergency text-white" href="tel:112">
            <Phone aria-hidden /> India emergency · 112
          </a>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl items-start gap-6 p-5 md:grid-cols-[21rem_1fr]">
        <nav aria-label="Main" className="panel space-y-1">
          {routes.map(({ path, title, icon: Icon }) => (
            <NavLink end className="control nav-item" key={path} to={path}>
              <Icon size={22} aria-hidden />{title}
            </NavLink>
          ))}
        </nav>
        <main id="content" tabIndex={-1} className="min-w-0 max-md:row-start-1">
          <Outlet />
        </main>
      </div>
    </>
  )
}
