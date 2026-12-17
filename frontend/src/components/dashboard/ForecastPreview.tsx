import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import type { ForecastEntry } from '../../api/dashboard'

const TemperatureChart = lazy(() => import('./TemperatureChart'))

export default function ForecastPreview({ days, coldSpell, city }: {
  days: ForecastEntry[]; coldSpell?: boolean; city: string
}) {
  return (
    <section className="panel min-w-0">
      <h2 className="text-xl font-bold">Five-day lows · {city}</h2>
      <p>Simulated forecast in °C</p>
      {coldSpell && <p className="font-semibold text-warning">Cold spell · {days[0]?.date} – {days[1]?.date}</p>}
      <div aria-hidden className="mx-[10%] mt-5 h-32">
        <Suspense fallback={null}><TemperatureChart days={days} /></Suspense>
      </div>
      <ol className="grid grid-cols-5 text-center text-base">
        {days.map(day => <li key={day.date} className="max-sm:mx-auto max-sm:max-w-10">
          {day.date}<strong className="block text-lg">{day.lowC}°C</strong>
        </li>)}
      </ol>
      <Link className="mt-4 inline-flex min-h-12 items-center gap-2 font-bold text-ocean hover:underline" to="/forecast">
        Forecast and advisories <ArrowRight aria-hidden size={20} />
      </Link>
    </section>
  )
}
