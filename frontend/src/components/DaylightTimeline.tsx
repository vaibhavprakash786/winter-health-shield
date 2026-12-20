import { useLanguage } from '../language'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { wardrobeUrl } from '../wardrobe/guidance'
import { Cloud, CloudRain, Sun, TriangleAlert, Clock } from 'lucide-react'
import { range, time, warning, protection, type DaylightHour, type DaylightPlan } from '../api/sunlight'

function value(n?: number, unit = '') {
  return n != null && Number.isFinite(n) ? n + unit : 'Unknown'
}

export function Conditions({ hour }: { hour: DaylightHour }) {
  const { display } = useLanguage()
  const rows = [
    ['Temperature', value(hour.temperatureC, ' °C')], ['Feels like', value(hour.feelsLike, ' °C')],
    ['Sunshine', value(hour.sunshineMinutes, ' min/h')], ['UV index', value(hour.uv)],
    ['US AQI', value(hour.usAqi)], ['PM2.5', value(hour.pm25, ' µg/m³')],
    ['Wind', value(hour.windKmh, ' km/h')], ['Precipitation', value(hour.precipitationPercent, '%')],
    ['Cloud cover', value(hour.cloudPercent, '%')], ['Direct sunlight', value(hour.directWm2, ' W/m²')],
  ]
  return <>
    <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
      {rows.map(([name, reading]) => <div key={name} className="rounded-xl bg-ice p-3">
        <dt className="text-base">{display(name)}</dt><dd className="font-bold">{display(reading)}</dd>
      </div>)}
    </dl>
    {hour.uv != null && hour.uv >= 3 && <p className="rounded-xl bg-orange-50 p-3 text-warning">{display(protection)}</p>}
  </>
}

export default function DaylightTimeline({ plan }: { plan: DaylightPlan }) {
  const { t, display, advisoryText } = useLanguage()
  const { hours } = plan
  const [selected, setSelected] = useState(plan.suggestedAt ?? hours[0]?.at)
  const [other, setOther] = useState('')
  const first = hours.find(h => h.at === selected) ?? hours[0]
  if (!first) return <p id="hours" className="panel">{t("Hourly conditions unavailable.")}</p>
  const alternatives = hours.filter(h => h !== first)
  const second = alternatives.find(h => h.at === other) ?? alternatives[0]
  const known = plan.sunrise && plan.sunset
  return <section id="hours" tabIndex={-1} className="panel space-y-4 scroll-mt-44">
    <h2 className="text-2xl font-bold">{t("Hourly conditions")}</h2>
    {plan.meta.simulated && <strong className="block text-warning">{t("Demonstration · Fictional hourly readings")}</strong>}
    {plan.meta.freshness !== 'recent' && <strong className="block text-warning">{t("Outdated or incomplete data")}</strong>}
    <p>{t("Choose an hour to inspect it. Times are in IST.")} {display(!known && 'Daylight boundaries are unknown. These hours may include night.')}</p>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {hours.map(h => {
        const alert = warning(plan, h)
        const Icon = h.weather === 'rain' ? CloudRain :
          h.sunshineMinutes == null ? Clock : h.sunshineMinutes ? Sun : Cloud
        return <button key={h.at} aria-pressed={first === h} onClick={() => setSelected(h.at)}
          className="rounded-xl border-2 border-blue-100 p-3 text-left text-base hover:border-ocean aria-pressed:border-pine aria-pressed:bg-teal-50">
          <strong className="flex flex-wrap items-center gap-2 text-lg"><Icon aria-hidden size={22} />{display(time(h.at))} · {display(value(h.temperatureC, ' °C'))}</strong>
          <span className="block">{t("Sun")} {display(value(h.sunshineMinutes, ' min'))} · UV {display(value(h.uv))}</span>
          <span className="block">PM2.5 {display(value(h.pm25, ' µg/m³'))}</span>
          <span className="block">US AQI {display(value(h.usAqi))}</span>
          {(alert || (h.uv ?? 0) >= 3) && <span className="block font-semibold text-warning">
            <TriangleAlert className="inline" size={18} aria-hidden /> {advisoryText(alert || 'UV protection needed')}
          </span>}
        </button>
      })}
    </div>
    <div aria-live="polite" className="space-y-3">
      <h3 className="text-xl font-bold">{t("Selected hour ·")} {display(range(first))}</h3>
      {plan.meta.simulated === false && plan.meta.freshness === 'recent' && Date.parse(first.at) > Date.parse(plan.meta.clock) &&
        <Link className="control text-ocean underline" to={wardrobeUrl(first.at)}>{t("Clothes for this hour")}</Link>}
      {warning(plan, first) && <p className="text-warning">{advisoryText(warning(plan, first)!)}</p>}
      <Conditions hour={first} />
    </div>
    {second && <div className="space-y-3 border-t border-blue-100 pt-4">
      <h3 className="text-xl font-bold">{t("Alternative conditions")}</h3>
      <label className="block font-semibold">{t("Compare with another hour")}
        <select className="entry mt-2" value={second.at} onChange={e => setOther(e.target.value)}>
          {alternatives.map(h => <option key={h.at} value={h.at}>{display(range(h))}</option>)}
        </select>
      </label>
      <div aria-live="polite" className="space-y-3">
        <p>{warning(plan, second) ? advisoryText(warning(plan, second)!) : display(differences(first, second, display))}</p>
        <Conditions hour={second} />
      </div>
    </div>}
  </section>
}

function differences(a: DaylightHour, b: DaylightHour, display: (text: string) => string) {
  const changes = [
    ['temperatureC', 'cooler', 'warmer'], ['pm25', 'lower PM2.5', 'higher PM2.5'],
    ['sunshineMinutes', 'less sunshine', 'more sunshine'], ['uv', 'lower UV', 'higher UV'],
    ['windKmh', 'lighter wind', 'stronger wind'], ['precipitationPercent', 'lower chance of rain', 'higher chance of rain'],
  ] as const
  const labels = changes.flatMap(([key, lower, higher]) => {
    const x = a[key], y = b[key]
    return x == null || y == null || x === y ? [] : [y < x ? lower : higher]
  })
  return labels.length ? display('Compared with your selection at') + ' ' + time(a.at) + ' · ' + labels.map(display).join(', ') + '.'
    : 'No difference can be shown from the available readings.'
}
