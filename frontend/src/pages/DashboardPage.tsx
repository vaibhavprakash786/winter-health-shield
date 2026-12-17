import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import { useDemo } from '../DemoProvider'
import { dashboardService, ist, type DashboardResponse } from '../api/dashboard'
import { scenarios, type Scenario } from '../data/dashboardScenarios'
import { WeatherCard, AirQualityCard } from '../components/dashboard/Readings'
import AdvisoryCard from '../components/dashboard/AdvisoryCard'
import ForecastPreview from '../components/dashboard/ForecastPreview'
import { EmergencyCard, ProfileSummary } from '../components/dashboard/Summaries'

function EnvironmentalPanel({ scenario, activity, retry }: {
  scenario: Scenario; activity: string; retry: () => void
}) {
  const [data, setData] = useState<DashboardResponse | 'failed' | null>(null)
  useEffect(() => {
    let active = true
    dashboardService.load(scenario, activity).then(
      result => { if (active) setData(result) },
      () => { if (active) setData('failed') },
    )
    return () => { active = false }
  }, [scenario, activity])

  if (!data) return <p role="status" className="panel">Loading simulated observations and advisory…</p>
  if (data === 'failed') return (
    <div className="panel" role="alert">
      <h2 className="text-xl font-bold text-warning">Data unavailable</h2>
      <p>The simulated request failed. Retry to restore the combined example.</p>
      <button className="primary mt-3" onClick={retry}>Retry</button>
    </div>
  )

  const { meta, weather, air, advisory, forecast } = data
  const recent = meta.freshness === 'recent' && weather && air && forecast?.length === 5 && advisory
  return <>
    <p className="rounded-xl bg-navy px-5 py-3 text-base text-white">
      <strong>Simulated data · {meta.city} only</strong> · Demo clock {ist(meta.clock)}.
      These examples are not live readings or medical assessments.
    </p>
    {recent ? <AdvisoryCard advisory={recent} /> :
      <div role="alert" className="panel border-orange-300 text-warning">
        <h2 className="text-xl font-bold">{meta.freshness === 'stale' ? 'Outdated observations' : 'Data unavailable'}</h2>
        <p>Advisory and forecast withheld. Check an up-to-date local source before planning activities.</p>
      </div>}
    <div className="grid gap-5 md:grid-cols-2">
      {weather && <WeatherCard weather={weather} meta={meta} />}
      {air && <AirQualityCard air={air} meta={meta} />}
    </div>
    {recent && forecast && <ForecastPreview days={forecast} coldSpell={data.coldSpell} city={meta.city} />}
  </>
}

export default function DashboardPage() {
  const { profile } = useDemo()
  const [scenario, setScenario] = useState<Scenario>('combined')
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 wrap-anywhere">
          <h1 className="text-3xl font-bold">Dashboard</h1>
          {profile && <p className="mt-2 flex flex-wrap items-center gap-2">
            Hello, {profile.name} <span className="flex min-w-0 items-center gap-1"><MapPin size={20} aria-hidden className="shrink-0" /> Profile city · {profile.city}</span>
          </p>}
        </div>
        {profile && <label className="min-w-0 font-semibold text-pine">Demo scenario
          <select className="entry mt-1" value={scenario} onChange={e => setScenario(e.target.value as Scenario)}>
            {Object.entries(scenarios).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>}
      </div>
      {profile ? <>
        <EnvironmentalPanel key={scenario} scenario={scenario} activity={profile.activity}
          retry={() => setScenario('combined')} />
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
