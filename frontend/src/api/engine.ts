import { apiFetch } from './transport'
import { displayCity, category, type DashboardResponse } from './dashboard'

export async function analyze(signal: AbortSignal, city?: string) {
  const response = await apiFetch(city ? '/api/outlook' : '/api/advisories', {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(city ? { city } : {}),
  })
  if (response.status === 401) throw new Error('Session expired. Log in again.')
  if (!response.ok) throw new Error('Live lookup failed. Check the Indian city name or try again later.')
  const data: DashboardResponse = await response.json()
  if (data.meta?.simulated !== false || !Number.isFinite(Date.parse(data.meta.clock)) ||
    (data.air && !category(data.air.aqi, data.air.scale)) ||
    (data.forecast && !Array.isArray(data.forecast))) throw new Error('Invalid live response.')
  for (const period of [data.advisory, ...(data.warnings ?? [])]) {
    if (period) period.explanation = period.explanation.replaceAll('Asia/Kolkata', 'IST')
  }
  data.meta.city = displayCity(data.meta.city)
  if (data.weather && !Number.isFinite(data.weather.temperatureC)) data.weather = undefined
  return data
}
