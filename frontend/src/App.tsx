import { HeartPulse, House, LogIn, UserPlus, ClipboardList, LayoutDashboard,
  CloudSun, Users, Phone, type LucideIcon } from 'lucide-react'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { ConditionsPreview } from './ConditionsPreview'

export const routes: { path: string; title: string; icon: LucideIcon }[] = [
  { path: '/', title: 'Home', icon: House },
  { path: '/login', title: 'Log in', icon: LogIn },
  { path: '/register', title: 'Register', icon: UserPlus },
  { path: '/profile', title: 'Health profile', icon: ClipboardList },
  { path: '/dashboard', title: 'Dashboard', icon: LayoutDashboard },
  { path: '/forecast', title: 'Forecast and advisories', icon: CloudSun },
  { path: '/family', title: 'Family care', icon: Users },
  { path: '/emergency', title: 'Emergency assistance', icon: Phone },
]

function Placeholder({ title }: { title?: string }) {
  return (
    <section className="panel">
      <p className="font-semibold text-pine">Development preview</p>
      <h1 className="my-3 text-3xl font-bold">{title ?? 'Page not found'}</h1>
      {title ? <p>This page is still in development.</p> :
        <Link className="control bg-ocean text-white" to="/">Return home</Link>}
    </section>
  )
}

export default function App() {
  return (
    <>
      <a href="#content" className="sr-only focus:not-sr-only focus:bg-white">Skip to content</a>
      <header className="border-b border-blue-100 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 p-5">
          <span className="flex items-center gap-3 text-2xl font-bold">
            <HeartPulse className="text-pine" size={32} aria-hidden />Winter Heart Shield
          </span>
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
        <main id="content" tabIndex={-1} className="max-md:row-start-1">
          <Routes>
            {import.meta.env.DEV && <Route path="/dev/conditions" element={<ConditionsPreview />} />}
            {routes.map(({ path, title }) => (
              <Route key={path} path={path} element={<Placeholder title={title} />} />
            ))}
            <Route path="*" element={<Placeholder />} />
          </Routes>
        </main>
      </div>
    </>
  )
}
