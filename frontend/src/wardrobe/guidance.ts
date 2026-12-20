import type { DashboardResponse } from '../api/dashboard'
import type { ClothingRecommendationRequest, ClothingRecommendationResponse, Layer } from './types'

export function availableHours(data: DashboardResponse) {
  return (data.forecast ?? []).flatMap(day => day.hourly ?? [])
    .filter(h => Date.parse(h.at) > Date.parse(data.meta.clock) && Number.isFinite(h.temperatureC))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
}

export function wardrobeUrl(at: string) {
  return '/wardrobe?at=' + encodeURIComponent(at)
}

const hourIST = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' })
export const periods = { Morning: [6, 12], Afternoon: [12, 17], Evening: [17, 22] } as const

export function conditions(data: DashboardResponse, selection: string, extraWarmth: boolean): ClothingRecommendationRequest {
  const { meta, weather, advisory } = data
  const hours = availableHours(data)
  const forecast = selection !== 'Now'
  const period = Object.entries(periods).find(([name]) => name === selection)?.[1]
  const slot = hours.find(h => {
    const hour = Number(hourIST.format(new Date(h.at)))
    return period ? hour >= period[0] && hour < period[1] : h.at === selection
  })
  const at = forecast ? slot?.at ?? '' : weather?.observedAt ?? meta.clock
  const later = hours.filter(h => Date.parse(h.at) > Date.parse(at) &&
    Date.parse(h.at) <= Date.parse(at) + 3 * 3600000)
  const warnings = [...(advisory ? [advisory] : []), ...(data.warnings ?? [])]
  return {
    city: meta.city, at, forecast, extraWarmth, freshness: meta.freshness,
    temperatureC: forecast ? slot?.temperatureC : weather?.temperatureC,
    feelsLike: forecast ? slot?.feelsLike : weather?.feelsLike,
    wind: forecast ? slot?.windKmh : weather?.wind, humidity: forecast ? slot?.humidity : weather?.humidity,
    laterC: later.length ? Math.min(...later.map(h => h.temperatureC)) : undefined,
    warnings: warnings.map(({ title, start, end }) => ({ title, start, end })),
  }
}

// Adjustable comfort defaults only. The environmental service owns all alerts.
export function recommend(c: ClothingRecommendationRequest): ClothingRecommendationResponse {
  const layers: Layer[] = []
  const reasons: string[] = []
  const result = { conditions: c, layers, reasons }
  if (c.freshness !== 'recent' || !Number.isFinite(c.temperatureC)) {
    reasons.push('Fresh temperature unavailable for this time. Choose another time or refresh.')
    return result
  }
  const t = Number.isFinite(c.feelsLike) ? c.feelsLike! : c.temperatureC!
  const cold = t < 12
  const cool = t < 20
  const windy = c.wind != null && c.wind >= 15
  const falling = c.laterC != null && c.laterC < c.temperatureC!
  const bundle = cold || c.extraWarmth
  reasons.push('Using ' + (Number.isFinite(c.feelsLike) ? 'feels-like temperature' : 'air temperature') + ' of ' + t + ' °C for comfort.')
  if (c.extraWarmth) reasons.push('You prefer extra warmth.')
  if (windy) reasons.push('Wind can make exposed areas feel colder.')
  if (!Number.isFinite(c.wind)) reasons.push('Wind is unknown. Check gusts before leaving.')
  if (falling) reasons.push('Available readings within three hours drop to ' + c.laterC + ' °C. Take a removable layer.')
  if (c.humidity != null && c.humidity >= 75) reasons.push('Humidity is high. Choose breathable layers and change damp clothes.')
  reasons.push('Remove a layer if you start feeling too warm.')
  function add(group: Layer['group'], garment: Layer['garment'], name: string, reason: string,
    optional = false, alternatives: Layer['alternatives'] = []) {
    layers.push({ group, garment, name, reason, optional, alternatives })
  }
  if (bundle) add('Base layer', 'Thermal innerwear', 'Thermal innerwear', 'Keep a warm layer close to your skin.')
  else add('Base layer', 'Long-sleeved top', 'Long-sleeved top', 'Light coverage that can be worn on its own.', false, cool ? [] : ['T-shirt', 'Shirt'])
  add('Insulating layer', 'Sweater', 'Woollen sweater, fleece or sweatshirt',
    'A removable middle layer traps warmth.', !(bundle || cool || falling), ['Fleece', 'Sweatshirt', 'Hoodie'])
  if (windy) add('Outer layer', 'Wind-resistant jacket', 'Wind-resistant jacket', 'A wind-resistant shell helps block gusts.')
  else if (cold) add('Outer layer', 'Coat', 'Insulated coat', 'An extra outer layer for the colder air.')
  else add('Outer layer', 'Jacket', 'Winter jacket', 'Carry a jacket for changes in temperature.', !bundle && !falling, ['Coat'])
  add('Head and neck', 'Cap', 'Woollen cap', 'Cover your ears outdoors.', !bundle && !windy)
  add('Head and neck', 'Scarf', 'Scarf or muffler', 'Cover gaps around the collar.', !bundle && !windy)
  add('Hands and feet', 'Gloves', 'Gloves', 'Keep your fingers covered in chilly air.', !bundle)
  add('Hands and feet', 'Socks', 'Warm socks', 'Keep feet dry and comfortable.', !cool && !bundle)
  add('Hands and feet', 'Shoes', 'Closed footwear', 'Cover your feet when outdoors.')
  add('Lower body', 'Trousers', 'Full-length trousers', 'Cover your legs against cool air.')
  if (bundle) add('Lower body', 'Thermal leggings', 'Thermal leggings', 'Wear under trousers for additional warmth.', !cold)
  return result
}
