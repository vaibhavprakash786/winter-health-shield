import { useLanguage } from '../../language'
import { CloudSun, Droplets, Wind, CloudFog } from 'lucide-react'
import { bands, usBands, category, ist, type AirQuality, type Metadata, type Weather } from '../../api/dashboard'

function Source({ meta, time }: { meta: Metadata; time: string }) {
  const { t, display } = useLanguage()
  return <p className="mt-auto pt-5 text-base text-slate-700">
    {meta.source} · {meta.city}<br />{t("Observed")} {display(ist(time))}
  </p>
}

export function WeatherCard({ weather, meta }: { weather: Weather; meta: Metadata }) {
  const { t, display, advisoryText } = useLanguage()
  const Icon = weather.description.includes('mist') ? CloudFog : CloudSun
  return (
    <section className="panel flex flex-col bg-linear-to-br from-white to-sky-100">
      <h2 className="text-xl font-bold">{t("Weather ·")} {meta.city}</h2>
      <div className="my-5 flex flex-wrap items-center justify-between gap-3">
        <strong className="text-6xl tracking-tight">{display(weather.temperatureC)}°C</strong>
        <Icon aria-hidden className="text-ocean" size={64} strokeWidth={1.5} />
      </div>
      <p>{advisoryText(weather.description)} {t("· Feels like")} {display(weather.feelsLike == null ? 'unavailable' : weather.feelsLike + '\u00b0C')}</p>
      <div className="mt-4 flex flex-wrap gap-4 border-t border-blue-200 pt-4">
        <span className="flex items-center gap-2"><Droplets aria-hidden />{t("Humidity")} {display(weather.humidity == null ? 'unavailable' : weather.humidity + '%')}</span>
        <span className="flex items-center gap-2"><Wind aria-hidden />{t("Wind")} {display(weather.wind == null ? 'unavailable' : weather.wind + ' km/h')}</span>
      </div>
      <Source time={weather.observedAt} meta={meta} />
    </section>
  )
}

export function AirQualityCard({ air, meta }: { air: AirQuality; meta: Metadata }) {
  const { display, t } = useLanguage()
  const label = category(air.aqi, air.scale)
  const colors = air.scale === 'US AQI' ? ['bg-pine', 'bg-yellow-400', 'bg-orange-500', 'bg-red-600', 'bg-purple-800', 'bg-rose-950'] : ['bg-pine', 'bg-lime-600', 'bg-yellow-500', 'bg-orange-600', 'bg-red-700', 'bg-purple-900']
  return (
    <section className="panel flex flex-col">
      <h2 className="text-xl font-bold">{display(air.scale)} · {meta.city}</h2>
      {label ? <>
        <div className="my-4 flex flex-wrap items-baseline gap-4">
          <strong className="text-6xl tracking-tight">{display(air.aqi)}</strong>
          <span className="text-2xl font-bold">{display(label)}</span>
        </div>
        <div role="meter" aria-label={display(air.scale)} aria-valuemin={0} aria-valuemax={500}
          aria-valuenow={air.aqi} aria-valuetext={air.aqi + ' · ' + display(label)} className="mb-5 flex gap-2">
          {(air.scale === 'US AQI' ? usBands : bands).map((band, i) => <span key={band} className={`h-3 flex-1 rounded-full ${colors[i]}
            ${label === band ? 'outline-2 outline-offset-2 outline-navy' : ''}`} />)}
        </div>
        {air.pm25 != null && <p className="font-semibold">PM2.5 · {display(air.pm25)} µg/m³</p>}
        <p>{t("Higher index values indicate more air pollution.")}</p>
      </> : <p>{t("Classification unavailable")}</p>}
      <Source time={air.observedAt} meta={meta} />
    </section>
  )
}
