import { useLanguage } from '../language'
import { EnvironmentalPanel, RefreshForecast } from '../context/EnvironmentalProvider'
import { Link } from 'react-router-dom'
import OtherPeriods from '../components/dashboard/OtherPeriods'
import { ist } from '../api/dashboard'
import { MapPin } from 'lucide-react'
import { useAccount } from '../AccountProvider'
import { WeatherCard, AirQualityCard } from '../components/dashboard/Readings'
import AdvisoryCard from '../components/dashboard/AdvisoryCard'
import ForecastPreview from '../components/dashboard/ForecastPreview'
import { EmergencyCard, ProfileSummary } from '../components/dashboard/Summaries'
import AdvisoryHistory from '../components/dashboard/AdvisoryHistory'
import SunlightCard from '../components/dashboard/SunlightCard'
import HeartHealthCard from '../components/dashboard/HeartHealthCard'
import { WardrobeCard } from '../wardrobe/LayerCards'

function Readings({ weather, air, meta }: import('../api/dashboard').DashboardResponse) {
  return <div className="grid gap-5 md:grid-cols-2">
    {weather && <WeatherCard weather={weather} meta={meta} />}
    {air && <AirQualityCard air={air} meta={meta} />}
  </div>
}

export default function DashboardPage() {
  const { t, display } = useLanguage()
  const { profile, session } = useAccount()
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 wrap-anywhere">
          <h1 className="text-3xl font-bold">{t("Dashboard")}</h1>
          {profile && <p className="mt-2 flex flex-wrap items-center gap-2">
            {t("Hello,")} {profile.name} <span className="flex min-w-0 items-center gap-1"><MapPin size={20} aria-hidden className="shrink-0" /> {t("Profile city ·")} {profile.city}</span>
          </p>}
        </div>
        {profile && <RefreshForecast />}
      </div>
      {profile ? <>
        <EnvironmentalPanel activity={profile.activity} historical={data => <Readings {...data} />}>
          {data => <>
            <AdvisoryCard advisory={data.advisory} clock={data.meta.clock} />
            {data.forecastIssued && <p className="text-base">{t("Forecast issued")} {display(ist(data.forecastIssued))}</p>}
            <OtherPeriods data={data} />
            <Readings {...data} />
            <SunlightCard data={data} />
            <WardrobeCard data={data} />
            <ForecastPreview days={data.forecast.slice(0, 5)} coldSpell={data.coldSpell}
              advisory={data.advisory} city={data.meta.city} />
          </>}
        </EnvironmentalPanel>
        <HeartHealthCard />
        <ProfileSummary profile={profile} />
        <AdvisoryHistory key={session?.email} />
      </> : <section className="panel">
        <h2 className="text-2xl font-bold">{t("Set up your profile")}</h2>
        <p className="my-4">{t("Save your city and preferences to see current conditions.")}</p>
        <Link to="/profile" className="primary">{t("Create profile")}</Link>
      </section>}
      <EmergencyCard />
    </div>
  )
}
