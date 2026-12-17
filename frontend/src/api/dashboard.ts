import type { Conditions } from './conditions'
import type { HealthProfile } from './demo'
import { fixtures, forecastDates, observation, oldObservation, scenarioTime, tips,
  type Scenario } from '../data/dashboardScenarios'

export interface Weather extends Pick<Conditions, 'temperatureC' | 'observedAt'> {
  feelsLike: number
  description: string
  wind: number
  humidity: number
}
export interface AirQuality extends Pick<Conditions, 'aqi' | 'scale' | 'observedAt'> {
  pm25?: number
}
export interface ForecastEntry { date: string; lowC: number }
export interface Advisory {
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
  coldSpell?: boolean
  advisory?: Advisory
}
export interface DashboardService {
  load(scenario: Scenario, activity: HealthProfile['activity']): Promise<DashboardResponse>
}

export const bands = ['Good', 'Satisfactory', 'Moderate', 'Poor', 'Very Poor', 'Severe'] as const
export function category(value: number, scale: string) {
  if (scale !== 'India National AQI' || !Number.isInteger(value) || value < 0) return undefined
  return bands[[50, 100, 200, 300, 400, 500].findIndex(limit => value <= limit)]
}

export function ist(timestamp: string) {
  return new Date(timestamp).toLocaleString('en-IN', {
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
    const air: AirQuality = { ...sample.air, observedAt, scale: 'India National AQI' }
    const age = Date.parse(meta.clock) - Date.parse(observedAt)
    if (!Number.isFinite(age) || age < 0 || !category(air.aqi, air.scale) ||
        ![weather.temperatureC, weather.feelsLike, weather.wind, weather.humidity].every(Number.isFinite) ||
        lows.length !== forecastDates.length || !lows.every(Number.isFinite)) return { meta }
    if (age >= 3600000) return { meta: { ...meta, freshness: 'stale' }, weather, air }

    return {
      meta: { ...meta, freshness: 'recent' }, weather, air, coldSpell,
      forecast: lows.map((lowC, index) => ({ date: forecastDates[index]!, lowC })),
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
