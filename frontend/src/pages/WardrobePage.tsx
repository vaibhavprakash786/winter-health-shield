import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Shirt } from 'lucide-react'
import { useAccount } from '../AccountProvider'
import { analyze } from '../api/engine'
import { ist, type DashboardResponse } from '../api/dashboard'
import { RefreshForecast, useForecastRevision } from '../context/EnvironmentalProvider'
import { availableHours, conditions, periods, recommend } from '../wardrobe/guidance'
import { compare } from '../wardrobe/compare'
import { Guidance, Warnings } from '../wardrobe/LayerCards'
import { outfitProvider } from '../wardrobe/recognition'
import Scanner from '../wardrobe/Scanner'
import { garments, type Choice, type Garment, type Outfit } from '../wardrobe/types'

function useWeather(city?: string) {
  const revision = useForecastRevision()
  const key = JSON.stringify([city, revision])
  const [state, setState] = useState<{ key: string; data?: DashboardResponse; error?: string }>()
  useEffect(() => {
    if (!city) return
    const controller = new AbortController()
    analyze(controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ key, data })
    }, () => {
      if (!controller.signal.aborted) setState({ key, error: 'Weather unavailable. Refresh or use the manual checklist.' })
    })
    return () => controller.abort()
  }, [key, city])
  return state?.key === key ? state : undefined
}

const choices: Choice[] = ['Cannot determine', 'Confirmed', 'Not wearing']

export default function WardrobePage() {
  const { profile, session } = useAccount()
  const weather = useWeather(profile?.city)
  const data = weather?.data
  const [params, setParams] = useSearchParams()
  const selected = params.get('at') ?? 'Now'
  const [extra, setExtra] = useState(false)
  const [outfit, setOutfit] = useState<Outfit>({})
  const [sources, setSources] = useState<Partial<Record<Garment, string>>>({})
  const [show, setShow] = useState(false)
  const hours = data ? availableHours(data) : []
  const advice = data && recommend(conditions(data, selected, extra))
  const result = advice && compare(outfit, advice)
  function choose(item: Garment, choice: Choice, source = 'Manual') {
    setOutfit(old => ({ ...old, [item]: choice }))
    setSources(old => ({ ...old, [item]: source }))
  }
  return <div className="space-y-5">
    <Link to="/dashboard" className="control text-ocean"><ArrowLeft aria-hidden />Back to dashboard</Link>
    <h1 className="text-3xl font-bold">Smart Winter Wardrobe</h1>
    <p>Prepare your winter outfit according to current and upcoming environmental conditions.</p>
    <section className="panel space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-2xl font-bold"><Shirt aria-hidden className="shrink-0 text-pine" />Smart Clothes Recommender</h2>
        {profile && <RefreshForecast />}
      </div>
      <a href="#scanner" className="control bg-ice text-ocean">Go to clothes scanner</a>
      {!profile ? <p><Link className="font-bold text-ocean underline" to="/profile">Save your city</Link> for local weather guidance.</p>
        : !weather ? <p role="status">Loading weather and advisories…</p>
        : weather.error ? <p role="alert" className="text-warning">{weather.error}</p>
        : data && advice && <>
          <p>{data.meta.simulated ? 'Simulated weather' : 'Live weather'} · {data.meta.source} · {data.meta.freshness} · Checked {ist(data.meta.clock)}</p>
          <Warnings advice={advice} clock={data.meta.clock} />
          <label className="block font-semibold">Outdoor time
            <select className="entry mt-1" value={selected} onChange={e => setParams({ at: e.target.value })}>
              <option value="Now">Current conditions</option>
              {Object.keys(periods).map(p => <option key={p} value={p}>{p} · next available</option>)}
              {advice.conditions.forecast && !advice.conditions.at && !Object.hasOwn(periods, selected) &&
                <option value={selected}>Selected hour unavailable</option>}
              <optgroup label="Custom forecast time">
                {hours.map(h => <option key={h.at} value={h.at}>{ist(h.at)}</option>)}
              </optgroup>
            </select>
          </label>
          <p className="text-base">Only available future readings are listed. Check the date for the next morning, afternoon or evening.</p>
          {data.forecastIssued && <p className="text-base">Forecast issued {ist(data.forecastIssued)}</p>}
          <label className="flex min-h-12 items-center gap-3 font-semibold"><input type="checkbox" className="size-6 shrink-0 accent-pine"
            checked={extra} onChange={e => setExtra(e.target.checked)} />I prefer extra warmth</label>
          <p className="font-bold text-pine">Local clothing guidance · Adjustable comfort suggestions</p>
          <Guidance advice={advice} />
        </>}
    </section>
    <Scanner key={session?.email} provider={outfitProvider(session?.email)} confirm={(g, source) => choose(g, 'Confirmed', source)} />
    <section className="panel space-y-4">
      <h2 className="text-2xl font-bold">Manual outfit checklist</h2>
      <p>Confirm what you wear, including hidden layers. Choose “Not wearing” only when you know. Check material, warmth and coverage yourself.</p>
      <p aria-live="polite" className="font-semibold text-pine">Confirmed · {garments.filter(g => outfit[g] === 'Confirmed').join(', ') || 'None yet'}</p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {garments.map(g => <label key={g} className="min-w-0 rounded-xl bg-ice p-3 font-semibold">{g}
          <select aria-label={g} className="entry mt-1 px-2! text-base" value={outfit[g] ?? choices[0]}
            onChange={e => choose(g, e.target.value as Choice)}>
            {choices.map(c => <option key={c}>{c}</option>)}
          </select>
          {outfit[g] === 'Confirmed' && <span className="text-base text-pine">{sources[g]}</span>}
        </label>)}
      </div>
      <button className="primary bg-pine" onClick={() => setShow(true)}>Compare outfit</button>
      <button className="control text-ocean underline" onClick={() => { setOutfit({}); setSources({}); setShow(false) }}>Clear checklist</button>
    </section>
    {show && <section className="panel space-y-3" aria-live="polite">
      <h2 className="text-2xl font-bold">Outfit comparison</h2>
      {result && advice && data && advice.layers.length ? <>
        <p>{data.meta.city} · {ist(advice.conditions.at)}</p>
        <p><strong>Confirmed</strong> · {result.confirmed.join(', ') || 'None yet'}</p>
        <p className="text-warning"><strong>Consider adding</strong> · {result.additions.map(l => l.name).join(', ') || 'No confirmed gaps'}</p>
        <p><strong>Optional</strong> · {result.optional.map(l => l.name).join(', ') || 'None marked as unworn'}</p>
        <p><strong>Cannot determine</strong> · {result.unknown.map(l => l.name).join(', ') || 'None'}</p>
        <p>{advice.reasons.join(' ')}</p>
        <Warnings advice={advice} clock={data.meta.clock} />
      </> : <p>Comparison needs a fresh reading. Your checklist remains available.</p>}
    </section>}
  </div>
}
