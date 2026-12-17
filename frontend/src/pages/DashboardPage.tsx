import { EnvironmentalPanel, ScenarioSelector } from '../context/EnvironmentalProvider'
import { Link } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import { useDemo } from '../DemoProvider'
import { WeatherCard, AirQualityCard } from '../components/dashboard/Readings'
import AdvisoryCard from '../components/dashboard/AdvisoryCard'
import ForecastPreview from '../components/dashboard/ForecastPreview'
import { EmergencyCard, ProfileSummary } from '../components/dashboard/Summaries'

function Readings({ weather, air, meta }: import('../api/dashboard').DashboardResponse) {
  return <div className="grid gap-5 md:grid-cols-2">
    {weather && <WeatherCard weather={weather} meta={meta} />}
    {air && <AirQualityCard air={air} meta={meta} />}
  </div>
}

export default function DashboardPage() {
  const { profile } = useDemo()
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 wrap-anywhere">
          <h1 className="text-3xl font-bold">Dashboard</h1>
          {profile && <p className="mt-2 flex flex-wrap items-center gap-2">
            Hello, {profile.name} <span className="flex min-w-0 items-center gap-1"><MapPin size={20} aria-hidden className="shrink-0" /> Profile city · {profile.city}</span>
          </p>}
        </div>
        {profile && <ScenarioSelector />}
      </div>
      {profile ? <>
        <EnvironmentalPanel activity={profile.activity} historical={data => <Readings {...data} />}>
          {data => <>
            <AdvisoryCard advisory={data.advisory} />
            <Readings {...data} />
            <ForecastPreview days={data.forecast.slice(0, 5)} coldSpell={data.coldSpell}
              advisory={data.advisory} city={data.meta.city} />
          </>}
        </EnvironmentalPanel>
        <ProfileSummary profile={profile} />
      </> : <section className="panel">
        <h2 className="text-2xl font-bold">Set up your demo profile</h2>
        <p className="my-4">Use fictional details to explore the dashboard. Refreshing this page clears demo progress.</p>
        <Link to="/profile" className="primary">Create profile</Link>
      </section>}
      <EmergencyCard />
    </div>
  )
}
