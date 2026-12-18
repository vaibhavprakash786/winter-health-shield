import { useState } from 'react'
import { Footprints, Sunrise, Sun } from 'lucide-react'
import type { Advisory, ForecastEntry } from '../../api/dashboard'

const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })

export default function Outing({ day, advisory, clock }: {
  day: ForecastEntry; advisory: Advisory; clock: string
}) {
  const slots = (day.hourly ?? []).filter(h =>
    Date.parse(h.at) > Date.parse(clock) && Number.isFinite(h.temperatureC))
  const target = advisory.activity === 'Evening' ? 18 : advisory.activity === 'Afternoon' ? 14 : 6
  const [first, setFirst] = useState(() => Math.max(0,
    slots.findIndex(h => Number(time.format(new Date(h.at)).slice(0, 2)) >= target)))
  const [second, setSecond] = useState(() => {
    const later = slots.findIndex(h => Number(time.format(new Date(h.at)).slice(0, 2)) >= 14)
    return later > first ? later : first > 0 ? first - 1 : 1
  })
  const a = slots[first], b = slots[second]
  if (!a || !b) return <p className="mt-3">Choose a date with two upcoming readings to compare outings.</p>
  const delta = Math.round((b.temperatureC - a.temperatureC) * 10) / 10
  const minutes = (at: string) => {
    const start = Date.parse(at)
    return Math.max(0, Math.round((Math.min(start + 1800000, Date.parse(advisory.end)) -
      Math.max(start, Date.parse(advisory.start))) / 60000))
  }
  const routine = advisory.level === 'Routine awareness'
  return <section className="mt-5 rounded-2xl bg-white p-4 sm:p-6" aria-label="Outing comparison">
    <h4 className="flex items-center gap-3 text-xl font-bold"><Footprints aria-hidden className="text-pine" /> Compare a 30-minute walk</h4>
    <p className="mt-1 text-base">Start temperatures and time inside the advisory period · IST</p>
    <div className="my-4 grid gap-3 sm:grid-cols-2">
      {[a, b].map((slot, i) => {
        const Icon = i ? Sun : Sunrise
        const label = i ? 'Alternative' : 'Usual start'
        return <div key={label} className={i ? 'rounded-xl bg-amber-50 p-4' : 'rounded-xl bg-sky-50 p-4'}>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={'walk-' + i} className="font-semibold">{label}</label>
            <Icon aria-hidden className={i ? 'text-warning' : 'text-ocean'} />
          </div>
          <select className="entry my-2" id={'walk-' + i} value={i ? second : first}
            onChange={e => {
              const next = Number(e.target.value)
              if (!i && next === second) setSecond(first)
              if (i && next === first) setFirst(second)
              if (i) setSecond(next)
              else setFirst(next)
            }}>
            {slots.map((h, index) => <option key={h.at} value={index}>{time.format(new Date(h.at))}</option>)}
          </select>
          <strong className="block text-3xl">{slot.temperatureC}°C</strong>
          {routine ? 'Routine outlook' : minutes(slot.at) + ' of 30 min in advisory'}
        </div>
      })}
    </div>
    <p className="font-bold text-pine">{delta === 0 ? 'Same starting temperature' :
      'Alternative starts ' + Math.abs(delta) + '°C ' + (delta > 0 ? 'warmer' : 'cooler')}</p>
    <p className="text-base">Daily AQI cannot tell which hour has cleaner air. Check current conditions before leaving.</p>
  </section>
}
