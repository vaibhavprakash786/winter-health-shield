import { useLanguage } from '../language'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { analyze } from '../api/engine'
import { ist, type Advisory, type DashboardResponse, type ForecastEntry } from '../api/dashboard'
import { timeline } from '../api/timeline'
import { useAccount } from '../AccountProvider'

const Context = createContext({ revision: 0, refresh: () => {} })

export function EnvironmentalProvider({ children }: { children: ReactNode }) {
  const [revision, update] = useState(0)
  const refresh = () => update(n => n + 1)
  useEffect(() => {
    const timer = window.setInterval(refresh, 15 * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [])
  return <Context.Provider value={{ revision, refresh }}>{children}</Context.Provider>
}

export function useForecastRevision() {
  return useContext(Context).revision
}

export function RefreshForecast() {
  const { t } = useLanguage()
  const { refresh } = useContext(Context)
  return <button className="control border border-ocean bg-white text-ocean" onClick={refresh}>{t("Refresh forecast")}</button>
}

interface PanelProps {
  activity: string
  children: (data: DashboardResponse & { advisory: Advisory; forecast: ForecastEntry[] }) => ReactNode
  historical?: (data: DashboardResponse) => ReactNode
}

export function EnvironmentalPanel(props: PanelProps) {
  const { revision } = useContext(Context)
  const { profile } = useAccount()
  return <Request key={JSON.stringify([revision, profile?.city, props.activity, profile?.conditions, profile?.age])} {...props} />
}

function Request({ children, historical }: PanelProps) {
  const { t, display } = useLanguage()
  const { refresh } = useContext(Context)
  const [data, setData] = useState<DashboardResponse | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    analyze(controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result)
    }, err => {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Live lookup failed.')
    })
    return () => controller.abort()
  }, [])

  const retry = <button className="primary mt-3" onClick={refresh}>{t("Retry")}</button>
  if (error) return <div role="alert" className="panel">
    <h2 className="text-xl font-bold text-warning">{t("Data unavailable")}</h2><p>{display(error)}</p>{display(retry)}
  </div>
  if (!data) return <p role="status" className="panel">{t("Loading weather, air quality and advisories…")}</p>

  const { meta, advisory, forecast } = data
  const period = timeline(advisory, meta.clock)
  return <>
    <p className="rounded-xl bg-navy px-5 py-3 text-base text-white">
      <strong>{t("Live lookup ·")} {meta.city}</strong> {t("· Checked")} {display(ist(meta.clock))} ·
      {' '}{display(meta.freshness)} {t("· Regional model estimates from")}{' '}
      <a className="underline" href="https://open-meteo.com/en/docs/air-quality-api">CAMS via Open-Meteo</a>{t(". Local ground-station readings may differ.")}
    </p>
    {meta.freshness === 'recent' && data.weather && data.air && !!forecast?.length && advisory &&
      period !== 'Invalid timing' && period !== 'Expired' ?
      children({ ...data, forecast, advisory }) : <>
        <div role="alert" className="panel border-orange-300 text-warning">
          <h2 className="text-xl font-bold">{display(meta.freshness === 'stale' ? 'Outdated observations' : 'Data unavailable')}</h2>
          {period === 'Expired' && advisory && <p>{t("Expired · Period ended")} {display(ist(advisory.end))}.</p>}
          {!forecast?.length && <p>{t("No forecast dates are available.")}</p>}
          {(!data.air || !data.weather) && <p>{t("Current weather or air quality is missing.")}</p>}
          {period === 'Invalid timing' && <p>{t("Advisory timing is unavailable.")}</p>}
          <p>{t("Refresh or check local updates before planning activities.")}</p>
          {display(retry)}
        </div>
        {display(meta.freshness === 'stale' && historical?.(data))}
      </>}
  </>
}
