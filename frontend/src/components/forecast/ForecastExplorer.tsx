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
  return <>
    <h4 className="my-4 flex items-center gap-2 font-bold"><Clock aria-hidden />Hourly forecast · IST</h4>
    {day.hourly?.length ?
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {day.hourly.map(hour => (
          <li key={hour.at} className="rounded-xl bg-white p-3 text-center">
            <time dateTime={hour.at}>{new Date(hour.at).toLocaleTimeString('en-IN', {
              timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit',
            })}</time>
            <strong className="block text-xl text-ocean">{degrees(hour.temperatureC)}</strong>
            {hour.feelsLike != null && <span>Feels like {degrees(hour.feelsLike)}</span>}
            {Date.parse(hour.at) > Date.parse(clock) && Number.isFinite(hour.temperatureC) &&
              <Link className="flex min-h-12 items-center justify-center font-bold text-ocean underline"
                to={wardrobeUrl(hour.at)}>Clothes</Link>}
          </li>
        ))}
      </ul> : <p>Hourly forecast unavailable for this date.</p>}
  </>
}

function AirForecast({ days }: { days: ForecastEntry[] }) {
  const available = days.filter(day => day.air && category(day.air.aqi, day.air.scale)).length
  const scale = days.find(day => day.air)?.air?.scale
  return (
    <section className="panel">
      <h2 className="flex items-center gap-3 text-2xl font-bold"><Wind aria-hidden /> Air quality forecast</h2>
      <p className="my-3">{scale ?? 'AQI unavailable'} · Longer bars mean higher pollution on a 0–500 scale.</p>
      {available < days.length && <p className="text-warning">
        AQI is available for {available} of {days.length} dates. Air quality forecasts may cover fewer days
        than temperature forecasts. A missing reading tells us nothing about pollution levels.
      </p>}
      <ul className="divide-y divide-blue-100">
        {days.map(({ date, air }) => {
          const label = air && category(air.aqi, air.scale)
          return (
            <li key={date} className="grid grid-cols-[5rem_1fr] items-center gap-2 py-3 sm:grid-cols-[5rem_1fr_12rem]">
              <strong>{date}</strong>
              {air && label ? <>
                <div aria-hidden className="h-3 rounded-full bg-ice">
                  <div style={{ width: air.aqi / 5 + '%' }} className="h-full rounded-full bg-ocean" />
                </div>
                <span className="max-sm:col-span-2 sm:text-right">{air.aqi} · {label}
                  {air.pm25 != null && <span className="block">PM2.5 {air.pm25} µg/m³</span>}
                </span>
              </> : <span>Unavailable</span>}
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
  const [selected, choose] = useState(days.find(day => day.hourly?.some(h => Date.parse(h.at) > Date.parse(clock)) && Date.parse(day.at) > Date.parse(clock)) ?? days[0]!)
  const air = selected.air
  const band = air && category(air.aqi, air.scale)
  const coldDays = coldSpell ? days.filter(day => overlaps(day, advisory)) : []
  return <>
    <section className="panel">
      <h2 className="text-2xl font-bold">{days.length === 7 ? 'Seven-day temperature forecast' : 'Temperature forecast'}</h2>
      <div className="my-4 flex flex-wrap gap-x-6 gap-y-2 font-semibold">
        <span className="text-ocean">━ Minimum °C</span>
        <span className="text-pine">┅ Maximum °C</span>
        {!!coldDays.length && <span className="rounded bg-orange-100 px-2 text-warning">
          Cold spell · {coldDays.map(day => day.date).join(', ')}
        </span>}
      </div>
      <Suspense fallback={<p role="status">Loading chart…</p>}>
        <DailyForecastChart days={days} selected={selected} coldDays={coldDays} choose={choose} />
      </Suspense>
      {days.length < 7 && <p className="text-warning">Partial forecast. Only {days.length} of 7 dates available.</p>}
      <p className="my-3">Select a date for details. Values show the low and high.</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {days.map(day => (
          <button key={day.at} aria-pressed={day.at === selected.at} onClick={() => choose(day)}
            className="rounded-xl border border-blue-200 px-1 py-3 text-base hover:border-ocean aria-pressed:bg-ocean aria-pressed:text-white">
            <strong className="block text-lg">{day.date}</strong>
            {degrees(day.lowC)} / {degrees(day.highC)}
          </button>
        ))}
      </div>
      <div aria-live="polite" className="mt-6 rounded-2xl bg-ice p-4 sm:p-6">
        <h3 className="mb-2 text-xl font-bold">{selected.date} · {selected.description ?? 'Description unavailable'}</h3>
        <p>Low {degrees(selected.lowC)} · High {degrees(selected.highC)}</p>
        <p>{air && band ? `${air.scale} forecast · ${air.aqi} (${band})` : 'AQI forecast unavailable'}</p>
        {overlaps(selected, advisory) && <p className="font-semibold text-warning">{advisory.title}</p>}
        {selected.hourly && selected.hourly.length > 0 && selected.hourly.length < 24 &&
          <p className="text-warning">Only {selected.hourly.length} hourly readings are available for this date.</p>}
        <Outing meta={meta} key={selected.at} day={selected} advisory={advisory} clock={clock} />
        <HourlyForecast day={selected} clock={clock} />
      </div>
    </section>
    <AirForecast days={days} />
  </>
}
