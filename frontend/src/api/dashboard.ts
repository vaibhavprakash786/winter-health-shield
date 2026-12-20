import { displayLocale } from '../language'
import type { Conditions } from './conditions'
import type { HealthProfile } from './profile'
import { sampleParticles, fixtures, forecastDates, observation, oldObservation, scenarioTime, tips, dailyWeather, hoursIST,
  type Scenario } from '../data/dashboardScenarios'

export interface Weather extends Pick<Conditions, 'temperatureC' | 'observedAt'> {
  feelsLike: number | null
  description: string
  wind: number | null
  humidity: number | null
}
export interface AirQuality extends Pick<Conditions, 'aqi' | 'scale' | 'observedAt'> {
  pm25?: number
}
export interface HourlyForecastEntry { at: string; temperatureC: number; feelsLike?: number; pm25?: number
  usAqi?: number; windKmh?: number; humidity?: number; uv?: number; cloudPercent?: number
  sunshineMinutes?: number; directWm2?: number; precipitationPercent?: number
}
export interface ForecastEntry {
  sunrise?: string; sunset?: string; suggestedAt?: string; reason?: string
  at: string
  date: string
  lowC: number
  highC?: number
  description?: string
  windows?: Pick<Advisory, 'start' | 'end'>[]
  hourly?: HourlyForecastEntry[]
  air?: Pick<AirQuality, 'aqi' | 'scale' | 'pm25'>
}
export interface Advisory {
  highlight?: string
  ruleId?: string
  ruleVersion?: string
  leadTimeMinutes?: number
  coverageComplete?: boolean
  personalizationNote?: string | null
  id: string
  level: string
  title: string
  explanation: string
  issued: string
  start: string
  end: string
  factors: string[]
  activity: HealthProfile['activity']
  precautions: { icon: keyof typeof tips; text: string }[]
}
export interface Metadata {
  simulated?: boolean
  source: string
  city: string
  clock: string
  freshness: 'recent' | 'missing' | 'stale'
}
export interface DashboardResponse {
  meta: Metadata
  weather?: Weather
  air?: AirQuality
  forecast?: ForecastEntry[]
  forecastIssued?: string
  coldSpell?: boolean
  warnings?: Pick<Advisory, 'id' | 'title' | 'explanation' | 'start' | 'end'>[]
  advisory?: Advisory
}
export interface DashboardService {
  load(scenario: Scenario, activity: HealthProfile['activity']): Promise<DashboardResponse>
}

export const bands = ['Good', 'Satisfactory', 'Moderate', 'Poor', 'Very Poor', 'Severe'] as const
export const usBands = ['Good', 'Moderate', 'Unhealthy for Sensitive Groups', 'Unhealthy', 'Very Unhealthy', 'Hazardous']
export function category(value: number, scale: string) {
  if (!Number.isInteger(value) || value < 0) return undefined
  if (scale === 'US AQI') return usBands[[50, 100, 150, 200, 300, 500].findIndex(limit => value <= limit)]
  if (scale !== 'India National AQI') return undefined
  return bands[[50, 100, 200, 300, 400, 500].findIndex(limit => value <= limit)]
}

export function displayCity(city: string) {
  return city.trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-IN')
    .replace(/(^|[\s-])\p{L}/gu, part => part.toLocaleUpperCase('en-IN'))
}

export function ist(timestamp: string) {
  if (!timestamp || !Number.isFinite(Date.parse(timestamp))) return 'unavailable'
  return new Date(timestamp).toLocaleString(displayLocale(), {
    timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short',
  }) + ' IST'
}

export const dashboardService: DashboardService = {
  async load(scenario, activity) {
    await new Promise(resolve => setTimeout(resolve, 200))
    if (scenario === 'failed') throw new Error('Simulated service failure')
    const meta: Metadata = {
      city: 'Patna', source: 'Winter Heart Shield simulation', clock: scenarioTime, freshness: 'missing',
    }
    if (scenario === 'missing') return { meta }
    const sample = fixtures[scenario === 'stale' ? 'combined' : scenario]
    const observedAt = scenario === 'stale' ? oldObservation : observation
    const { lows, coldSpell, ...conditions } = sample.weather
    const weather = { ...conditions, observedAt }
    const { outlook, ...particles } = sample.air
    const air: AirQuality = { ...particles, observedAt, scale: 'India National AQI' }
    const age = Date.parse(meta.clock) - Date.parse(observedAt)
    if (!Number.isFinite(age) || age < 0 || !category(air.aqi, air.scale) ||
        ![weather.temperatureC, weather.feelsLike, weather.wind, weather.humidity].every(Number.isFinite) ||
        lows.length !== forecastDates.length || !lows.every(Number.isFinite)) return { meta }
    if (age >= 3600000) return { meta: { ...meta, freshness: 'stale' }, weather, air }

    const daily = coldSpell ? dailyWeather.cold : dailyWeather.mild
    return {
      meta: { ...meta, freshness: 'recent' }, weather, air, coldSpell,
      forecastIssued: scenarioTime,
      forecast: lows.map((lowC, index) => {
        const at = forecastDates[index]!
        const aqi = outlook[index]
        return {
          at, lowC, highC: daily.highs[index], description: daily.descriptions[index],
          date: new Date(at).toLocaleDateString('en-GB', {
            timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short',
          }),
          air: aqi == null ? undefined : { aqi, scale: air.scale },
          hourly: daily.hours[index]?.map((temperatureC, i) => ({
            pm25: sampleParticles[scenario]?.[index]?.[i],
            at: at.replace('T00', 'T' + hoursIST[i]), temperatureC,
          })),
        }
      }),
      advisory: {
        id: 'PAT-1812-' + scenario.toUpperCase(), issued: scenarioTime,
        start: '2026-12-19T05:00:00+05:30',
        end: coldSpell ? '2026-12-20T10:00:00+05:30' : '2026-12-19T10:00:00+05:30',
        title: sample.title, level: sample.level, explanation: sample.explanation,
        factors: sample.factors, activity,
        precautions: sample.precautions.map(icon => ({ icon, text: tips[icon] })),
      },
    }
  },
}
