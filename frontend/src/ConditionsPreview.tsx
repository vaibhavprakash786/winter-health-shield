import { useLanguage } from './language'
import { useEffect, useState } from 'react'
import { mockConditions, type ConditionsState, type ConditionsSource } from './api/conditions'

// Temporary freshness window for development fixtures.
const freshnessMs = 60 * 60 * 1000

export function ConditionsPreview({ source = mockConditions }: { source?: ConditionsSource }) {
  const { t, display } = useLanguage()
  const [state, setState] = useState<ConditionsState>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    let timer: number | undefined
    source(controller.signal).then(data => {
      if (controller.signal.aborted) return
      const remaining = Date.parse(data.observedAt) + freshnessMs - Date.now()
      setState({ status: remaining > 0 ? 'ready' : 'stale', data })
      if (remaining > 0) {
        timer = window.setTimeout(() => setState({ status: 'stale', data }), remaining)
      }
    }).catch(() => {
      if (!controller.signal.aborted) setState({ status: 'error' })
    })
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [source])

  return (
    <section className="panel mt-5" aria-live="polite">
      <h2 className="font-bold text-pine">{t("Simulated data · For testing only")}</h2>
      {state.status === 'loading' && <p>{t("Loading sample…")}</p>}
      {state.status === 'error' && <p className="text-warning">{t("Conditions unavailable.")}</p>}
      {state.status === 'stale' && <p className="text-warning">{t("Outdated sample")}</p>}
      {'data' in state && <>
        <p>{display(state.data.temperatureC)} °C · {display(state.data.scale)} {display(state.data.aqi)}</p>
        <time dateTime={state.data.observedAt}>
          {display(new Date(state.data.observedAt).toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short',
          }))} IST
        </time>
      </>}
    </section>
  )
}
