import { EnvironmentalPanel, RefreshForecast } from '../context/EnvironmentalProvider'
import { Link } from 'react-router-dom'
import { ist } from '../api/dashboard'
import { MapPin } from 'lucide-react'
import { useAccount } from '../AccountProvider'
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
  const { profile } = useAccount()
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 wrap-anywhere">
          <h1 className="text-3xl font-bold">Dashboard</h1>
          {profile && <p className="mt-2 flex flex-wrap items-center gap-2">
            Hello, {profile.name} <span className="flex min-w-0 items-center gap-1"><MapPin size={20} aria-hidden className="shrink-0" /> Profile city · {profile.city}</span>
          </p>}
        </div>
        {profile && <RefreshForecast />}
      </div>
      {profile ? <>
        <EnvironmentalPanel activity={profile.activity} historical={data => <Readings {...data} />}>
          {data => <>
            <AdvisoryCard advisory={data.advisory} />
            {!!data.warnings?.length && <section className="panel">
              <h2 className="text-xl font-bold">Other advisory periods</h2>
              {data.warnings.map(warning => <details key={warning.id} className="mt-3 border-t border-blue-100">
                <summary className="cursor-pointer py-3 font-semibold text-warning">
                  {warning.title}
                  <span className="block text-base text-navy">{ist(warning.start)} to {ist(warning.end)}</span>
                </summary>
                <p>{warning.explanation}</p>
              </details>)}
            </section>}
            <Readings {...data} />
            <ForecastPreview days={data.forecast.slice(0, 5)} coldSpell={data.coldSpell}
              advisory={data.advisory} city={data.meta.city} />
          </>}
        </EnvironmentalPanel>
        <ProfileSummary profile={profile} />
      </> : <section className="panel">
        <h2 className="text-2xl font-bold">Set up your profile</h2>
        <p className="my-4">Save your city and preferences to see current conditions.</p>
        <Link to="/profile" className="primary">Create profile</Link>
      </section>}
      <EmergencyCard />
    </div>
  )
}
