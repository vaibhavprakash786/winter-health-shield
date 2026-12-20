import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import type { Advisory, ForecastEntry } from '../../api/dashboard'
import { overlaps } from '../../api/timeline'

const TemperatureChart = lazy(() => import('./TemperatureChart'))

export default function ForecastPreview({ days, coldSpell, city, advisory }: {
  days: ForecastEntry[]; coldSpell?: boolean; city: string; advisory: Advisory
}) {
  const affected = coldSpell ? days.filter(day => overlaps(day, advisory)) : []
  return (
    <section className="panel min-w-0">
      <h2 className="text-xl font-bold">{days.length === 5 ? 'Five-day lows' : 'Daily lows'} · {city}</h2>
      <p>Forecast in °C</p>
      {!!affected.length && <p className="font-semibold text-warning">Cold spell · {affected.map(day => day.date).join(', ')}</p>}
      <div aria-hidden className="mx-[10%] mt-5 h-32">
        <Suspense fallback={null}><TemperatureChart days={days} /></Suspense>
      </div>
      <ol className="grid grid-cols-5 text-center text-base">
        {days.map(day => <li key={day.date} className="max-sm:mx-auto max-sm:max-w-10">
          {day.date}<strong className="block text-lg">{Number.isFinite(day.lowC) ? day.lowC + '\u00b0C' : 'N/A'}</strong>
        </li>)}
      </ol>
      <p className="mt-4">Compare walk times, check PM2.5 and copy a family note in Hindi or English.</p>
      <Link className="mt-4 inline-flex min-h-12 items-center gap-2 font-bold text-ocean hover:underline" to="/forecast">
        Forecast and advisories <ArrowRight aria-hidden size={20} />
      </Link>
    </section>
  )
}
