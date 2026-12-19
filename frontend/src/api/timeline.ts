import type { Advisory, ForecastEntry } from './dashboard'

function instant(value?: string) {
  if (!value || !/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(value)) return NaN
  const date = value.slice(0, 10)
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) && new Date(date).toISOString().startsWith(date) ? parsed : NaN
}

export function windowStatus(window: Partial<Pick<Advisory, 'start' | 'end'>>, clock: string) {
  const start = instant(window.start)
  const end = instant(window.end)
  const now = instant(clock)
  if (!(start < end) || !Number.isFinite(now)) return 'Timing unavailable'
  if (now >= end) return 'Expired'
  return now >= start ? 'Active now' : 'Upcoming'
}

export function timeline(advisory: Partial<Advisory> | undefined, clock: string) {
  const [issued, start, end, now] = [advisory?.issued, advisory?.start, advisory?.end, clock].map(instant) as
    [number, number, number, number]
  if (![issued, start, end, now].every(Number.isFinite) || issued > now || start >= end || issued >= end)
    return 'Invalid timing'
  const status = windowStatus(advisory ?? {}, clock)
  if (status === 'Expired') return status
  if (status === 'Active now') return 'In progress'
  const minutes = Math.floor((start - issued) / 60000)
  if (!minutes) return 'Under one minute'
  const hours = Math.floor(minutes / 60)
  return [hours && hours + (hours === 1 ? ' hour' : ' hours'), minutes % 60 && minutes % 60 + ' min']
    .filter(Boolean).join(' ')
}

// Forecast days start at local midnight in India, where the UTC offset is fixed.
export function overlaps(day: ForecastEntry, advisory: Advisory) {
  const midnight = Date.parse(day.at)
  return midnight < Date.parse(advisory.end) && midnight + 86400000 > Date.parse(advisory.start)
}
