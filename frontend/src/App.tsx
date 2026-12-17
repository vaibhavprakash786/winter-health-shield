import { House, LogIn, UserPlus, ClipboardList, LayoutDashboard,
  CloudSun, Users, Phone, type LucideIcon } from 'lucide-react'
import { Link, Route, Routes } from 'react-router-dom'
import { ConditionsPreview } from './ConditionsPreview'
import AppLayout from './layouts/AppLayout'
import PublicLayout from './layouts/PublicLayout'
import LandingPage from './pages/LandingPage'

export const routes: { path: string; title: string; icon: LucideIcon; public?: boolean }[] = [
  { path: '/', title: 'Home', icon: House },
  { path: '/login', title: 'Log in', icon: LogIn, public: true },
  { path: '/register', title: 'Register', icon: UserPlus, public: true },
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
  function placeholders(isPublic: boolean) {
    return routes.filter(route => route.path !== '/' && !!route.public === isPublic)
      .map(({ path, title }) => (
        <Route key={path} path={path} element={<Placeholder title={title} />} />
      ))
  }

  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<LandingPage />} />
        {placeholders(true)}
      </Route>
      <Route element={<AppLayout routes={routes} />}>
        {placeholders(false)}
        {import.meta.env.DEV && <Route path="/dev/conditions" element={<ConditionsPreview />} />}
        <Route path="*" element={<Placeholder />} />
      </Route>
    </Routes>
  )
}
