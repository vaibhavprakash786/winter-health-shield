import { useLanguage } from './language'
import type { Account } from './api/account'
import { House, LogIn, UserPlus, ClipboardList, LayoutDashboard,
  CloudSun, Sun, Users, Phone, HeartPulse, type LucideIcon } from 'lucide-react'
import HeartHealthPage from './pages/HeartHealthPage'
import SunlightPage from './pages/SunlightPage'
import { Shirt } from 'lucide-react'
import WardrobePage from './pages/WardrobePage'
import { Link, Route, Routes } from 'react-router-dom'
import { ConditionsPreview } from './ConditionsPreview'
import AppLayout from './layouts/AppLayout'
import PublicLayout from './layouts/PublicLayout'
import LandingPage from './pages/LandingPage'
import AuthPage from './pages/AuthPage'
import ProfilePage from './pages/ProfilePage'
import DashboardPage from './pages/DashboardPage'
import ForecastPage from './pages/ForecastPage'
import FamilyPage from './pages/FamilyPage'
import EmergencyPage from './pages/EmergencyPage'
import { AccountProvider } from './AccountProvider'

export const routes: { path: string; title: string; icon: LucideIcon; public?: boolean }[] = [
  { path: '/', title: 'Home', icon: House },
  { path: '/login', title: 'Log in', icon: LogIn, public: true },
  { path: '/register', title: 'Register', icon: UserPlus, public: true },
  { path: '/dashboard', title: 'Dashboard', icon: LayoutDashboard },
  { path: '/heart-health', title: 'Daily Heart Health', icon: HeartPulse },
  { path: '/forecast', title: 'Forecast and advisories', icon: CloudSun },
  { path: '/sunlight', title: 'Sunlight Planner', icon: Sun },
  { path: '/wardrobe', title: 'Smart Winter Wardrobe', icon: Shirt },
  { path: '/family', title: 'Family care', icon: Users },
  { path: '/profile', title: 'Health profile', icon: ClipboardList },
  { path: '/emergency', title: 'Emergency assistance', icon: Phone },
]

function NotFound() {
  const { t } = useLanguage()
  return (
    <section className="panel">
      <p className="font-semibold text-pine">Winter Heart Shield</p>
      <h1 className="my-3 text-3xl font-bold">{t("Page not found")}</h1>
      <Link className="control bg-ocean text-white" to="/">{t("Return home")}</Link>
    </section>
  )
}

export default function App({ initial }: { initial?: Account }) {
  return (
    <AccountProvider initial={initial}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<LandingPage />} />
          <Route path="/register" element={<AuthPage key="register" register />} />
          <Route path="/login" element={<AuthPage key="login" />} />
        </Route>
        <Route element={<AppLayout routes={routes} />}>
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/heart-health" element={<HeartHealthPage />} />
          <Route path="/forecast" element={<ForecastPage />} />
          <Route path="/sunlight" element={<SunlightPage />} />
          <Route path="/wardrobe" element={<WardrobePage />} />
          <Route path="/family" element={<FamilyPage />} />
          <Route path="/emergency" element={<EmergencyPage />} />
          {import.meta.env.DEV && <Route path="/dev/conditions" element={<ConditionsPreview />} />}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </AccountProvider>
  )
}
