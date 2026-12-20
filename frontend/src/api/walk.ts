import type { Advisory, HourlyForecastEntry } from './dashboard'

type Window = Pick<Advisory, 'start' | 'end'>

// Count the union so a cold and pollution warning cannot double-count a minute.
export function overlapMinutes(at: string, windows: Window[]) {
  const start = Date.parse(at)
  const end = start + 30 * 60000
  let cursor = start
  let total = 0
  const ranges = windows.map(w => ({ from: Date.parse(w.start), to: Date.parse(w.end) }))
  for (const { from, to } of ranges.sort((a, b) => a.from - b.from)) {
    if (!Number.isFinite(from + to) || to <= from) return undefined
    total += Math.max(0, Math.min(to, end) - Math.max(cursor, from))
    cursor = Math.max(cursor, to)
  }
  return Math.round(total / 60000)
}

export function hasParticles(h: HourlyForecastEntry): h is HourlyForecastEntry & { pm25: number } {
  return h.pm25 != null && Number.isFinite(h.pm25) && h.pm25 >= 0
}

export function findStart(hours: HourlyForecastEntry[], usual: HourlyForecastEntry,
  delay: number, windows: Window[]) {
  const base = overlapMinutes(usual.at, windows)
  if (!hasParticles(usual) || base == null) return { reason: 'Missing PM2.5 or advisory timing at your usual start.' }
  const later = hours.filter(h => {
    const diff = Date.parse(h.at) - Date.parse(usual.at)
    return diff > 0 && diff <= delay * 3600000
  }).sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  if (!later.length) return { reason: 'No later forecast starts in this range today.' }
  const measured = later.filter(hasParticles)
  if (!measured.length) return { reason: 'No matching PM2.5 forecasts for later starts.' }
  const match = measured.find(h => h.temperatureC > usual.temperatureC && h.pm25 < usual.pm25 &&
    (overlapMinutes(h.at, windows) ?? Infinity) <= base)
  if (match) return { match }
  return { reason: 'No measured start in this range is warmer with less PM2.5 and no extra advisory minutes.' }
}
