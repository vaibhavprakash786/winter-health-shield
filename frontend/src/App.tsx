import { useLanguage } from './language'
import type { Account } from './api/account'
import { House, LogIn, UserPlus, ClipboardList, LayoutDashboard,
  CloudSun, Sun, Users, Phone, HeartPulse, type LucideIcon } from 'lucide-react'
import HeartHealthPage from './pages/HeartHealthPage'
import SunlightPage from './pages/SunlightPage'
import { Shirt } from 'lucide-react'
import WardrobePage from './pages/WardrobePage'
import { cloud } from './api/transport'
import PreventiveEducation from './components/planner/PreventiveEducation'
import { Link, Navigate, Outlet, Route, Routes } from 'react-router-dom'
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
import { AccountProvider, useAccount } from './AccountProvider'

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

function PersonalRoutes() {
  const { session } = useAccount()
  // Local SQLite development retains the fictional guest previews.
  return cloud && !session ? <Navigate replace to="/login" /> : <Outlet />
}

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
          <Route path="/welcome" element={<Navigate replace to="/" />} />
          <Route path="/education" element={<PreventiveEducation profile={null} />} />
          <Route path="/privacy" element={<article className="panel space-y-4">
            <h1 className="heading">Privacy and limitations</h1>
            <p>City searches use Open-Meteo. Weather and US AQI readings can be delayed or missing.
              Environmental guidance cannot diagnose illness or establish medical safety.</p>
            <p>{cloud ? 'Amazon Cognito manages sign-in. DynamoDB stores your profile, family preferences, advisory history and any planner backups you save.' :
              'Local development accounts use an unencrypted database on this computer.'}
              Use fictional details for this demonstration. Sign out on shared devices.</p>
            {cloud && <p>History is marked for expiry after 90 days. Profiles and saved backups have no automatic expiry.
              Use your profile to export or delete account data. Recovery copies may persist after deletion.</p>}
            <Link className="control underline" to="/emergency">Emergency assistance</Link>
          </article>} />
          <Route path="/register" element={<AuthPage key="register" register />} />
          <Route path="/login" element={<AuthPage key="login" />} />
        </Route>
        <Route element={<AppLayout routes={routes} />}>
          <Route element={<PersonalRoutes />}>
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/heart-health" element={<HeartHealthPage />} />
          <Route path="/forecast" element={<ForecastPage />} />
          <Route path="/sunlight" element={<SunlightPage />} />
          <Route path="/wardrobe" element={<WardrobePage />} />
          <Route path="/family" element={<FamilyPage />} />
          </Route>
          <Route path="/emergency" element={<EmergencyPage />} />
          {import.meta.env.DEV && <Route path="/dev/conditions" element={<ConditionsPreview />} />}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </AccountProvider>
  )
}
