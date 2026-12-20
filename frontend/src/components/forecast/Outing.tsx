import { useLanguage } from '../../language'
import { useState } from 'react'
import { Footprints, Sunrise, Sun } from 'lucide-react'
import FamilyNote from './FamilyNote'
import { wardrobeUrl } from '../../wardrobe/guidance'
import { findStart, hasParticles, overlapMinutes } from '../../api/walk'
import type { Metadata, Advisory, ForecastEntry } from '../../api/dashboard'

const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })

export default function Outing({ meta, day, advisory, clock }: {
  meta?: Metadata; day: ForecastEntry; advisory: Advisory; clock: string
}) {
  const { t, display } = useLanguage()
  const slots = (day.hourly ?? []).filter(h =>
    Date.parse(h.at) > Date.parse(clock) && Number.isFinite(h.temperatureC))
  const target = advisory.activity === 'Evening' ? 18 : advisory.activity === 'Afternoon' ? 14 : 6
  const [first, setFirst] = useState(() => Math.max(0,
    slots.findIndex(h => Number(time.format(new Date(h.at)).slice(0, 2)) >= target)))
  const [second, setSecond] = useState(() => {
    const later = slots.findIndex(h => Number(time.format(new Date(h.at)).slice(0, 2)) >= 14)
    return later > first ? later : first > 0 ? first - 1 : 1
  })
  const [delay, setDelay] = useState(8)
  const a = slots[first], b = slots[second]
  if (!a || !b) return <p className="mt-3">{t("Comparison unavailable. Choose a date with at least two future temperature readings.")}</p>
  const delta = Math.round((b.temperatureC - a.temperatureC) * 10) / 10
  const windows = day.windows ?? (advisory.level === 'Routine awareness' ? [] : [advisory])
  const minutes = (at: string) => overlapMinutes(at, windows)
  const { match, reason } = findStart(slots, a, delay, windows)
  const usualMinutes = minutes(a.at)
  const alternativeMinutes = minutes(b.at)
  const gap = (Date.parse(b.at) - Date.parse(a.at)) / 3600000
  const conflict = hasParticles(a) && hasParticles(b) && delta * (b.pm25 - a.pm25) > 0
  const row = (slot: typeof a) => [
    time.format(new Date(slot.at)), slot.temperatureC + '\u00b0C',
    'PM2.5 ' + slot.pm25 + ' \u00b5g/m\u00b3', minutes(slot.at) + ' / 30 min',
  ].join('  |  ')
  return <section className="mt-5 rounded-2xl bg-white p-4 sm:p-6" aria-label={t("Outing comparison")}>
    <h4 className="flex items-center gap-3 text-xl font-bold"><Footprints aria-hidden className="text-pine" /> {t("Compare a 30-minute walk")}</h4>
    <p className="mt-1 text-base">{t("Choose two starts to compare. The search below uses your maximum delay · IST")}</p>
    <div className="my-4 grid gap-3 sm:grid-cols-2">
      {[a, b].map((slot, i) => {
        const Icon = i ? Sun : Sunrise
        const label = i ? 'Alternative' : 'Usual start'
        return <div key={label} className={i ? 'rounded-xl bg-amber-50 p-4' : 'rounded-xl bg-sky-50 p-4'}>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={'walk-' + i} className="font-semibold">{display(label)}</label>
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
            {slots.map((h, index) => <option key={h.at} value={index}>{display(time.format(new Date(h.at)))}</option>)}
          </select>
          <strong className="block text-3xl">{display(slot.temperatureC)}°C</strong>
          <p className="font-semibold">PM2.5 {display(hasParticles(slot) ? slot.pm25 + ' \u00b5g/m\u00b3' : 'unavailable')}</p>
          {display(minutes(slot.at) == null ? 'Timing unavailable' : minutes(slot.at) + ' ' + t('of 30 min in advisory'))}
          <a className="flex min-h-12 items-center font-bold text-ocean underline" href={wardrobeUrl(slot.at)}>
            {t("Clothes for")} {display(time.format(new Date(slot.at)))} IST
          </a>
        </div>
      })}
    </div>
    <p className="font-bold text-pine">{display(delta === 0 ? 'Same starting temperature' :
      t('Alternative starts') + ' ' + Math.abs(delta) + '°C ' + display(delta > 0 ? 'warmer' : 'cooler'))}</p>
    {hasParticles(a) && hasParticles(b) && <p>{display(b.pm25 === a.pm25 ? 'Same forecast PM2.5' :
      t('PM2.5 is') + ' ' + Number(Math.abs(b.pm25 - a.pm25).toFixed(1)) + ' \u00b5g/m\u00b3 ' + display(b.pm25 > a.pm25 ? 'higher' : 'lower'))}</p>}
    <div role="status" className="mt-2 space-y-1 font-semibold text-warning">
      {usualMinutes != null && alternativeMinutes != null && usualMinutes > 0 && alternativeMinutes > 0 &&
        <p>{t("Both walks overlap an advisory period.")}</p>}
      {conflict && <p>{t("The warmer start also has higher PM2.5.")}</p>}
      {(!hasParticles(a) || !hasParticles(b)) && <p>{t("Missing PM2.5 prevents a pollution comparison.")}</p>}
      {(gap < 0 || gap > delay) && <p>{t("The selected alternative is outside your delay window.")}</p>}
    </div>
    <div className="my-4 rounded-xl bg-teal-50 p-4">
      <label className="flex flex-wrap items-center gap-3 font-semibold">{t("I can delay my walk by up to")}
        <select className="entry w-auto" value={delay} onChange={e => setDelay(Number(e.target.value))}>
          {[1, 2, 4, 6, 8].map(n => <option key={n} value={n}>{display(n)} {display(n === 1 ? 'hour' : 'hours')}</option>)}
        </select>
      </label>
      <p role="status" className="mt-3">{display(match ? 'Earliest available match with warmer air, lower PM2.5 and no extra advisory minutes' : reason)}</p>
      {match === b && <p className="font-bold">{t("Showing the earliest match at")} {display(time.format(new Date(b.at)))} IST.</p>}
      {match && match !== b && <button className="primary mt-2" onClick={() => setSecond(slots.indexOf(match))}>
        {t("Compare")} {display(time.format(new Date(match.at)))} {t("IST with my usual start")}
      </button>}
    </div>
    <p className="text-base">{t("Start-time estimates only. Lower pollution can still be harmful. Check local conditions before leaving.")}</p>
    {meta?.simulated === false && <p className="text-base">{t("Regional model, not a street reading.")}
      {' '}<a className="underline" href="https://open-meteo.com/en/docs/air-quality-api">CAMS via Open-Meteo</a>
    </p>}
    {hasParticles(a) && hasParticles(b) && minutes(a.at) != null && minutes(b.at) != null &&
      <FamilyNote key={a.at + b.at} meta={meta} date={day.at} usual={row(a)} alternative={row(b)} />}
  </section>
}
