import { useLanguage } from '../../language'
import Outing from './Outing'
import { Link } from 'react-router-dom'
import { wardrobeUrl } from '../../wardrobe/guidance'
import { lazy, Suspense, useState } from 'react'
import { Clock, Wind } from 'lucide-react'
import { category, type Metadata, type Advisory, type ForecastEntry } from '../../api/dashboard'
import { overlaps } from '../../api/timeline'

const DailyForecastChart = lazy(() => import('./DailyForecastChart'))

function degrees(value?: number) {
  return Number.isFinite(value) ? value + '°C' : 'Unavailable'
}

function HourlyForecast({ day, clock }: { day: ForecastEntry; clock: string }) {
  const { t, display, language } = useLanguage()
  return <>
    <h4 className="my-4 flex items-center gap-2 font-bold"><Clock aria-hidden />{t("Hourly forecast · IST")}</h4>
    {day.hourly?.length ?
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {day.hourly.map(hour => (
          <li key={hour.at} className="rounded-xl bg-white p-3 text-center">
            <time dateTime={hour.at}>{display(new Date(hour.at).toLocaleTimeString(language, {
              timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit',
            }))}</time>
            <strong className="block text-xl text-ocean">{display(degrees(hour.temperatureC))}</strong>
            {hour.feelsLike != null && <span>{t("Feels like")} {display(degrees(hour.feelsLike))}</span>}
            {Date.parse(hour.at) > Date.parse(clock) && Number.isFinite(hour.temperatureC) &&
              <Link className="flex min-h-12 items-center justify-center font-bold text-ocean underline"
                to={wardrobeUrl(hour.at)}>{t("Clothes")}</Link>}
          </li>
        ))}
      </ul> : <p>{t("Hourly forecast unavailable for this date.")}</p>}
  </>
}

function AirForecast({ days }: { days: ForecastEntry[] }) {
  const { t, display } = useLanguage()
  const available = days.filter(day => day.air && category(day.air.aqi, day.air.scale)).length
  const scale = days.find(day => day.air)?.air?.scale
  return (
    <section className="panel">
      <h2 className="flex items-center gap-3 text-2xl font-bold"><Wind aria-hidden /> {t("Air quality forecast")}</h2>
      <p className="my-3">{display(scale ?? 'AQI unavailable')} {t("· Longer bars mean higher pollution on a 0–500 scale.")}</p>
      {available < days.length && <p className="text-warning">
        {t("AQI is available for")} {display(available)} {t("of")} {display(days.length)} {t("dates. Air quality forecasts may cover fewer days than temperature forecasts. A missing reading tells us nothing about pollution levels.")}
      </p>}
      <ul className="divide-y divide-blue-100">
        {days.map(({ date, air }) => {
          const label = air && category(air.aqi, air.scale)
          return (
            <li key={date} className="grid grid-cols-[5rem_1fr] items-center gap-2 py-3 sm:grid-cols-[5rem_1fr_12rem]">
              <strong>{display(date)}</strong>
              {air && label ? <>
                <div aria-hidden className="h-3 rounded-full bg-ice">
                  <div style={{ width: air.aqi / 5 + '%' }} className="h-full rounded-full bg-ocean" />
                </div>
                <span className="max-sm:col-span-2 sm:text-right">{display(air.aqi)} · {display(label)}
                  {air.pm25 != null && <span className="block">PM2.5 {display(air.pm25)} µg/m³</span>}
                </span>
              </> : <span>{t("Unavailable")}</span>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function ForecastExplorer({ meta, days, advisory, clock, coldSpell }: {
  meta: Metadata; days: ForecastEntry[]; advisory: Advisory; clock: string; coldSpell?: boolean
}) {
  const { display, t, advisoryText } = useLanguage()
  const [selected, choose] = useState(days.find(day => day.hourly?.some(h => Date.parse(h.at) > Date.parse(clock)) && Date.parse(day.at) > Date.parse(clock)) ?? days[0]!)
  const air = selected.air
  const band = air && category(air.aqi, air.scale)
  const coldDays = coldSpell ? days.filter(day => overlaps(day, advisory)) : []
  return <>
    <section className="panel">
      <h2 className="text-2xl font-bold">{display(days.length === 7 ? 'Seven-day temperature forecast' : 'Temperature forecast')}</h2>
      <div className="my-4 flex flex-wrap gap-x-6 gap-y-2 font-semibold">
        <span className="text-ocean">{t("━ Minimum °C")}</span>
        <span className="text-pine">{t("┅ Maximum °C")}</span>
        {!!coldDays.length && <span className="rounded bg-orange-100 px-2 text-warning">
          {t("Cold spell ·")} {coldDays.map(day => display(day.date)).join(', ')}
        </span>}
      </div>
      <Suspense fallback={<p role="status">{t("Loading chart…")}</p>}>
        <DailyForecastChart days={days} selected={selected} coldDays={coldDays} choose={choose} />
      </Suspense>
      {days.length < 7 && <p className="text-warning">{t("Partial forecast. Only")} {display(days.length)} {t("of 7 dates available.")}</p>}
      <p className="my-3">{t("Select a date for details. Values show the low and high.")}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {days.map(day => (
          <button key={day.at} aria-pressed={day.at === selected.at} onClick={() => choose(day)}
            className="rounded-xl border border-blue-200 px-1 py-3 text-base hover:border-ocean aria-pressed:bg-ocean aria-pressed:text-white">
            <strong className="block text-lg">{display(day.date)}</strong>
            {display(degrees(day.lowC))} / {display(degrees(day.highC))}
          </button>
        ))}
      </div>
      <div aria-live="polite" className="mt-6 rounded-2xl bg-ice p-4 sm:p-6">
        <h3 className="mb-2 text-xl font-bold">{display(selected.date)} · {advisoryText(selected.description ?? 'Description unavailable')}</h3>
        <p>{t("Low")} {display(degrees(selected.lowC))} {t("· High")} {display(degrees(selected.highC))}</p>
        <p>{display(air && band ? `${air.scale} ${t('forecast')} · ${air.aqi} (${display(band)})` : 'AQI forecast unavailable')}</p>
        {overlaps(selected, advisory) && <p className="font-semibold text-warning">{advisoryText(advisory.title)}</p>}
        {selected.hourly && selected.hourly.length > 0 && selected.hourly.length < 24 &&
          <p className="text-warning">{t("Only")} {display(selected.hourly.length)} {t("hourly readings are available for this date.")}</p>}
        <Outing meta={meta} key={selected.at} day={selected} advisory={advisory} clock={clock} />
        <HourlyForecast day={selected} clock={clock} />
      </div>
    </section>
    <AirForecast days={days} />
  </>
}
