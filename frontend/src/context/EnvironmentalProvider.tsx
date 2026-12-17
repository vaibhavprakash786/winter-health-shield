import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { scenarios, type Scenario } from '../data/dashboardScenarios'
import { dashboardService, ist, type Advisory, type DashboardResponse, type ForecastEntry } from '../api/dashboard'
import { timeline } from '../api/timeline'

interface Selection { scenario: Scenario; select: (value: Scenario) => void }
const Context = createContext<Selection | null>(null)

export function EnvironmentalProvider({ children }: { children: ReactNode }) {
  const [scenario, select] = useState<Scenario>('combined')
  return <Context.Provider value={{ scenario, select }}>{children}</Context.Provider>
}

export function ScenarioSelector() {
  const { scenario, select } = useContext(Context)!
  return (
    <label className="min-w-0 font-semibold text-pine">Demo scenario
      <select className="entry mt-1" value={scenario} onChange={e => select(e.target.value as Scenario)}>
        {Object.entries(scenarios).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
  )
}

interface PanelProps {
  activity: string
  children: (data: DashboardResponse & { advisory: Advisory; forecast: ForecastEntry[] }) => ReactNode
  historical?: (data: DashboardResponse) => ReactNode
}

export function EnvironmentalPanel(props: PanelProps) {
  const { scenario, select } = useContext(Context)!
  return <Request key={scenario + props.activity} {...props} scenario={scenario} select={select} />
}

function Request({ activity, scenario, select, children, historical }: PanelProps & Selection) {
  const [data, setData] = useState<DashboardResponse | 'failed' | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    dashboardService.load(scenario, activity).then(
      result => { if (active) setData(result) },
      () => { if (active) setData('failed') },
    )
    return () => { active = false }
  }, [scenario, activity, attempt])

  if (!data) return <p role="status" className="panel">Loading simulated observations and advisory…</p>
  const retry = <button className="primary mt-3" onClick={() => {
    if (scenario === 'combined') {
      setData(null)
      setAttempt(count => count + 1)
    }
    else select('combined')
  }}>Retry</button>
  if (data === 'failed') return (
    <div className="panel" role="alert">
      <h2 className="text-xl font-bold text-warning">Data unavailable</h2>
      <p>The simulated request failed. Retry to restore the combined example.</p>
      {retry}
    </div>
  )

  const { meta, advisory, forecast } = data
  const period = timeline(advisory, meta.clock)
  return <>
    <p className="rounded-xl bg-navy px-5 py-3 text-base text-white">
      <strong>Simulated data · {meta.city} only</strong> · Demo clock {ist(meta.clock)}.
      These examples are not live readings or medical assessments.
    </p>
    {meta.freshness === 'recent' && data.weather && data.air && forecast && forecast.length > 0 && advisory &&
      period !== 'Invalid timing' && period !== 'Expired' ?
      children({ ...data, forecast, advisory }) : <>
        <div role="alert" className="panel border-orange-300 text-warning">
          <h2 className="text-xl font-bold">{meta.freshness === 'stale' ? 'Outdated observations' : 'Data unavailable'}</h2>
          {advisory && <p>{period}</p>}
          <p>Advisory and forecast withheld. Check an up-to-date local source before planning activities.
            Retry to restore the combined example.</p>
          {retry}
        </div>
        {meta.freshness === 'stale' && historical?.(data)}
      </>}
  </>
}
