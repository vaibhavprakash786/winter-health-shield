import { category, type DashboardResponse } from './dashboard'
import type { HealthProfile } from './demo'
import type { Scenario } from '../data/dashboardScenarios'

export const connected = !!document.querySelector('meta[name="local-engine"]')
export type Choice = Scenario | 'live'

export async function analyze(choice: Choice, profile: HealthProfile, signal: AbortSignal) {
  const { age, conditions, activity, city } = profile
  const live = choice === 'live'
  const response = await fetch('/api/advisories', {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: live ? 'live' : 'demo', city: live ? city : 'Patna', countryCode: 'IN',
      scenario: live ? undefined : choice, profile: { age, conditions, activity },
    }),
  })
  if (!response.ok) throw new Error('Analysis failed')
  const data: DashboardResponse = await response.json()
  if (!data.meta || !Number.isFinite(Date.parse(data.meta.clock)) ||
    (data.air && !category(data.air.aqi, data.air.scale)) ||
    (data.forecast && !Array.isArray(data.forecast))) throw new Error('Invalid analysis')
  return data
}
