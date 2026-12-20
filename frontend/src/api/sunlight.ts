import { displayLocale, translate } from '../language'
import { category, type DashboardResponse, type Metadata } from './dashboard'

export interface DaylightHour {
  weather?: 'rain' | 'cloud' | 'sun'
  at: string
  temperatureC?: number
  feelsLike?: number
  pm25?: number
  usAqi?: number
  sunshineMinutes?: number
  directWm2?: number
  cloudPercent?: number
  uv?: number
  windKmh?: number
  precipitationPercent?: number
  caution?: string
}

export interface DaylightPlan {
  current?: Pick<DashboardResponse, 'weather' | 'air'>
  meta: Metadata
  issued?: string
  sunrise?: string
  sunset?: string
  hours: DaylightHour[]
  warnings: { start: string; end: string; title: string }[]
  // Only the intelligence service (or an explicit fixture) may nominate an hour.
  suggestedAt?: string
  reason?: string
}

const zone = 'Asia/Kolkata'
export function localDay(at: string, locale = 'en-IN') {
  return new Date(at).toLocaleDateString(locale, { timeZone: zone, dateStyle: 'medium' })
}
export function time(at: string) {
  return new Date(at).toLocaleTimeString(displayLocale(), { timeZone: zone, timeStyle: 'short' })
}
export function range(hour: DaylightHour) {
  return time(hour.at) + ' – ' + time(new Date(Date.parse(hour.at) + 3600000).toISOString()) + ' IST'
}

export function fromDashboard(data: DashboardResponse): DaylightPlan {
  const { meta, advisory, warnings, forecast, forecastIssued } = data
  const day = forecast?.find(d => localDay(d.at) === localDay(meta.clock))
  const periods = [...(warnings ?? [])]
  if (advisory && advisory.level !== 'Routine awareness') periods.unshift(advisory)
  const blocks = periods.map(({ start, end, title }) => ({ start, end, title }))
  for (const w of day?.windows ?? []) {
    if (!blocks.some(b => b.start === w.start && b.end === w.end))
      blocks.push({ ...w, title: 'Environmental warning' })
  }
  return {
    sunrise: day?.sunrise, sunset: day?.sunset, suggestedAt: day?.suggestedAt, reason: day?.reason,
    meta, issued: forecastIssued, warnings: blocks, current: { weather: data.weather, air: data.air },
    hours: (day?.hourly ?? []).filter(h => localDay(h.at) === localDay(meta.clock)
      && Date.parse(h.at) + 3600000 > Date.parse(meta.clock))
      .map(h => ({ ...h })),
  }
}

export function warning(plan: DaylightPlan, hour: DaylightHour) {
  const start = Date.parse(hour.at)
  return plan.warnings.find(w => !(Date.parse(w.start) < Date.parse(w.end)) ||
    (Date.parse(w.start) < start + 3600000 && Date.parse(w.end) > start))?.title || hour.caution
}

export function opportunity(plan: DaylightPlan): { hour?: DaylightHour; message: string } {
  const { meta, issued, hours, sunrise, sunset, reason } = plan
  const now = Date.parse(meta.clock)
  if (meta.freshness === 'stale') return { message: 'Outdated forecast. Refresh before making plans.' }
  if (meta.freshness !== 'recent' || (!issued && !(sunrise && meta.simulated === false)) || !Number.isFinite(now) || (issued && !(Date.parse(issued) <= now)))
    return { message: 'Forecast timing unavailable.' }
  if (sunset && now >= Date.parse(sunset)) return { message: 'No remaining daylight today.' }
  const hour = hours.find(h => h.at === plan.suggestedAt)
  const check = hour ? [hour] : hours
  if (!check.length) return { message: 'No remaining hourly forecast today.' }
  if (check.every(h => !Number.isFinite(h.pm25) || h.usAqi == null || !category(h.usAqi, 'US AQI')))
    return { message: 'Hourly air quality is incomplete.' + (check.every(h => h.sunshineMinutes == null)
      ? ' Sunshine information is also missing.' : '') }
  if (!sunrise || !sunset || check.every(h => !Number.isFinite(h.sunshineMinutes)))
    return { message: 'Sunshine information is missing.' }
  const none = 'No suitable outdoor opportunity.'
  if (!hour) return { message: none + (reason ? ' ' + reason : '') }
  const caution = warning(plan, hour)
  if (caution) return { message: none + ' ' + caution }
  const start = Date.parse(hour.at)
  const within = (v: number | undefined, max = Infinity) => v != null && Number.isFinite(v) && v >= 0 && v <= max
  if (!(start >= now && start >= Date.parse(sunrise) && start + 3600000 <= Date.parse(sunset))
    || localDay(hour.at) !== localDay(meta.clock) || !Number.isFinite(hour.temperatureC)
    || !Number.isFinite(hour.feelsLike) || !within(hour.pm25) || !within(hour.uv)
    || !within(hour.cloudPercent, 100) || !within(hour.windKmh) || !within(hour.precipitationPercent, 100)
    || !within(hour.sunshineMinutes, 60) || !hour.sunshineMinutes || !reason)
    return { message: none }
  return { hour, message: reason }
}

export const protection = 'At UV 3 or higher, seek shade, wear covering clothes, a wide-brimmed hat and UV-protective sunglasses, and use sunscreen on exposed skin.'

export function familyPlan(plan: DaylightPlan) {
  const { hour } = opportunity(plan)
  if (!hour) return ''
  return [
    plan.meta.simulated ? 'DEMONSTRATION ONLY · Fictional forecast' : 'Daylight plan',
    plan.meta.city, localDay(hour.at, displayLocale()), range(hour), hour.temperatureC + ' °C',
    'US AQI ' + hour.usAqi, 'UV ' + hour.uv, protection,
    'Recheck local advisories first. This is a possible start window, not a recommended exposure duration.',
  ].map((line, index) => index === 1 ? line : translate(line, displayLocale())).join('\n')
}
