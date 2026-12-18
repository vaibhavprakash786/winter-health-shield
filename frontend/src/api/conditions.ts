export interface Conditions {
  observedAt: string
  temperatureC: number
  aqi: number
  scale: 'India National AQI' | 'US AQI'
}

export type ConditionsState =
  | { status: 'loading' | 'error' }
  | { status: 'ready' | 'stale'; data: Conditions }

export type ConditionsSource = (signal: AbortSignal) => Promise<Conditions>

export const mockConditions: ConditionsSource = async (signal) => {
  const response = await fetch('/mock/conditions.json', { signal })
  if (!response.ok) throw new Error('Conditions unavailable')
  const data: Partial<Conditions> | null = await response.json()
  if (!data || typeof data.observedAt !== 'string' ||
      !/(Z|[+-]\d\d:\d\d)$/.test(data.observedAt) ||
      !Number.isFinite(Date.parse(data.observedAt)) ||
      Date.parse(data.observedAt) > Date.now() ||
      typeof data.temperatureC !== 'number' || !Number.isFinite(data.temperatureC) ||
      typeof data.aqi !== 'number' || !Number.isInteger(data.aqi) ||
      data.aqi < 0 || data.aqi > 500 || data.scale !== 'India National AQI') {
    throw new Error('Invalid conditions')
  }
  return { observedAt: data.observedAt, temperatureC: data.temperatureC,
    aqi: data.aqi, scale: data.scale }
}
