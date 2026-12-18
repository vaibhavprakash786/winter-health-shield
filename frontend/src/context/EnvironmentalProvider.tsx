import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { analyze, connected, type Choice } from '../api/engine'
import { useDemo } from '../DemoProvider'
import { scenarios } from '../data/dashboardScenarios'
import { dashboardService, ist, type Advisory, type DashboardResponse, type ForecastEntry } from '../api/dashboard'
import { timeline } from '../api/timeline'

interface Selection { scenario: Choice; select: (value: Choice) => void }
const Context = createContext<Selection | null>(null)

export function EnvironmentalProvider({ children }: { children: ReactNode }) {
  const [scenario, select] = useState<Choice>('combined')
  return <Context.Provider value={{ scenario, select }}>{children}</Context.Provider>
}

export function ScenarioSelector() {
  const { scenario, select } = useContext(Context)!
  return (
    <label className="min-w-0 font-semibold text-pine">{connected ? 'Data source' : 'Demo scenario'}
      <select className="entry mt-1" value={scenario} onChange={e => select(e.target.value as Choice)}>
        {connected && <option value="live">Live weather and air - Profile city, India</option>}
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
  const { profile } = useDemo()
  const live = scenario === 'live'
  const [data, setData] = useState<DashboardResponse | 'failed' | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const request = connected && profile && scenario !== 'missing' && scenario !== 'stale' && scenario !== 'failed'
      ? analyze(scenario, profile, controller.signal)
      : scenario === 'live' ? Promise.reject() : dashboardService.load(scenario, activity)
    request.then(
      result => { if (active) setData(result) },
      () => { if (active) setData('failed') },
    )
    return () => { active = false; controller.abort() }
  }, [scenario, activity, attempt, profile])

  if (!data) return <p role="status" className="panel">Loading observations and advisory…</p>
  const retry = <button className="primary mt-3" onClick={() => {
    if (live || scenario === 'combined') {
      setData(null)
      setAttempt(count => count + 1)
    }
    else select('combined')
  }}>Retry</button>
  if (data === 'failed') return (
    <div className="panel" role="alert">
      <h2 className="text-xl font-bold text-warning">Data unavailable</h2>
      <p>{live ? 'Live lookup failed. Check your city or try again.' : 'Example unavailable. Retry the combined example.'}</p>
      {retry}
    </div>
  )

  const { meta, advisory, forecast } = data
  const period = timeline(advisory, meta.clock)
  return <>
    <p className="rounded-xl bg-navy px-5 py-3 text-base text-white">
      {live ? <><strong>Live lookup - {meta.city}</strong> at {ist(meta.clock)}. Check local updates before going out.</> : <>
      <strong>Simulated data · {meta.city} only</strong> · Demo clock {ist(meta.clock)}.
      These examples are not live readings or medical assessments.</>}
    </p>
    {meta.freshness === 'recent' && data.weather && data.air && forecast && forecast.length > 0 && advisory &&
      period !== 'Invalid timing' && period !== 'Expired' ?
      children({ ...data, forecast, advisory }) : <>
        <div role="alert" className="panel border-orange-300 text-warning">
          <h2 className="text-xl font-bold">{meta.freshness === 'stale' ? 'Outdated observations' : 'Data unavailable'}</h2>
          {advisory && <p>{period}</p>}
          <p>Advisory and forecast withheld. Check an up-to-date local source before planning activities.
            {!live && 'Retry to restore the combined example.'}</p>
          {retry}
        </div>
        {meta.freshness === 'stale' && historical?.(data)}
      </>}
  </>
}
