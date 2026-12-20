import { Footprints, Hand, Shirt, Snowflake, Umbrella, Wind, Layers, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ist, type DashboardResponse } from '../api/dashboard'
import { windowStatus } from '../api/timeline'
import { conditions, recommend } from './guidance'
import type { ClothingRecommendationResponse, Layer } from './types'

const icons = {
  'Base layer': Shirt, 'Insulating layer': Layers, 'Outer layer': Wind,
  'Head and neck': Snowflake, 'Hands and feet': Hand, 'Lower body': Footprints,
}

function LayerCard({ layer }: { layer: Layer }) {
  const Icon = icons[layer.group]
  return <li className="rounded-2xl border border-blue-100 bg-white p-4">
    <div className="flex flex-wrap items-center gap-2 text-base font-semibold text-pine">
      <Icon aria-hidden size={24} />{layer.group}
    </div>
    <h3 className="my-2 text-xl font-bold">{layer.name}</h3>
    <p>{layer.reason}</p>
    <span className={'mt-3 inline-block rounded-full px-3 py-1 text-base font-bold ' +
      (layer.optional ? 'bg-ice text-ocean' : 'bg-teal-50 text-pine')}>{layer.optional ? 'Optional' : 'Suggested'}</span>
  </li>
}

export function WardrobeCard({ data }: { data: DashboardResponse }) {
  const { layers, conditions: c } = recommend(conditions(data, 'Now', false))
  return <section className="panel space-y-3">
    <h2 className="flex items-center gap-3 text-2xl font-bold"><Shirt className="shrink-0 text-pine" aria-hidden />Smart Winter Wardrobe</h2>
    <p>{c.temperatureC} °C {c.feelsLike != null && ' · Feels like ' + c.feelsLike + ' °C'} · Local clothing guidance</p>
    <p>{layers.filter(l => !l.optional).slice(0, 3).map(l => l.name).join(' · ')}</p>
    <Link to="/wardrobe" className="control bg-pine text-white">Open wardrobe <ChevronRight aria-hidden /></Link>
  </section>
}

export function Warnings({ advice, clock }: { advice: ClothingRecommendationResponse; clock: string }) {
  const { warnings } = advice.conditions
  return <div className="space-y-2 rounded-xl bg-orange-50 p-4 text-warning">
    {warnings.map((w, i) => <p key={i}><strong>{windowStatus(w, clock)} · {w.title}</strong><br />{ist(w.start)} – {ist(w.end)}</p>)}
    {!warnings.length && <p>Advisories unavailable. Check local updates.</p>}
    <p>Clothing helps with comfort. It cannot establish medical safety or remove environmental risks.</p>
    <Link className="inline-flex min-h-12 items-center font-bold underline" to="/forecast">Review forecast and advisories</Link>
  </div>
}

export function Guidance({ advice }: { advice: ClothingRecommendationResponse }) {
  const { conditions: c, layers, reasons } = advice
  const readings = [
    ['Air', c.temperatureC, ' °C'], ['Feels like', c.feelsLike, ' °C'],
    ['Wind', c.wind, ' km/h'], ['Humidity', c.humidity, '%'],
  ] as const
  return <>
    <div className="space-y-3 rounded-2xl bg-navy p-4 text-white" aria-live="polite">
      <strong>{c.city} · {c.forecast ? 'Forecast' : 'Observed'} · {ist(c.at)}</strong>
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {readings.map(([name, value, unit]) => <div key={name}>
          <dt className="text-base text-blue-100">{name}</dt>
          <dd className="text-xl font-bold">{Number.isFinite(value) ? String(value) + unit : 'Unknown'}</dd>
        </div>)}
      </dl>
    </div>
    <div className="space-y-2">
      <h3 className="flex items-center gap-2 text-xl font-bold"><Umbrella aria-hidden />Why these clothes?</h3>
      <ul className="list-disc pl-6">{reasons.map(text => <li key={text}>{text}</li>)}</ul>
    </div>
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {layers.map(layer => <LayerCard key={layer.garment} layer={layer} />)}
    </ul>
  </>
}
