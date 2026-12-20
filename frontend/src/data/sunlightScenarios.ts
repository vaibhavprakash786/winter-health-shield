import type { DaylightPlan } from '../api/sunlight'

export const scenarios = [
  'Clear with improving air', 'Sunny with severe pollution', 'Strong cold winds',
  'Cloudy skies', 'Missing air quality', 'High UV exposure', 'Stale forecast',
  'After sunset', 'Rain expected', 'Missing sunshine', 'No suitable opportunity',
] as const

export function example(index: number): DaylightPlan {
  const at = (hour: number, minute = '00') => '2026-12-20T' + String(hour).padStart(2, '0') + ':' + minute + ':00+05:30'
  const reason = [
    'Air quality improves from the morning. This hour offers more sunshine and gentler wind than the earlier hours.',
    'Sunny but air pollution is severe.', 'Strong cold winds despite the sunshine.',
    'Cloudy conditions limit sunshine.', undefined, 'High UV exposure.',
    undefined, undefined, 'Rain expected.', undefined, 'Warnings cover the remaining daylight.',
  ][index]
  return {
    meta: { simulated: true, source: 'Fictional winter scenario', city: 'Patna',
      clock: at(index === 7 ? 18 : 9, '15'), freshness: index === 6 ? 'stale' : 'recent' },
    issued: index === 6 ? '2026-12-19T08:00:00+05:30' : at(9),
    sunrise: at(6, '31'), sunset: at(17, '02'),
    suggestedAt: index === 0 ? at(11) : undefined, reason,
    warnings: index === 10 ? [{ start: at(9), end: at(17), title: 'Active environmental warning' }] : [],
    hours: [10, 11, 12, 13, 14, 15, 16].map((hour, i) => ({
      weather: index === 8 ? 'rain' : index === 3 ? 'cloud' : undefined,
      at: at(hour), temperatureC: index === 2 ? 9 : [16, 19, 20, 21, 21, 20, 18][i],
      feelsLike: index === 2 ? 4 : [14, 18, 19, 20, 20, 19, 16][i],
      sunshineMinutes: index === 9 ? undefined : index === 3 || index === 8 ? 0 : [28, 53, 49, 42, 38, 30, 19][i],
      cloudPercent: index === 3 || index === 8 ? 98 : 12,
      directWm2: [3, 8, 9].includes(index) ? undefined : [235, 398, 410, 390, 310, 240, 130][i],
      usAqi: index === 4 ? undefined : index === 1 ? 340 : [88, 48, 50, 54, 57, 60, 63][i],
      pm25: index === 4 ? undefined : index === 1 ? 260 : [29, 8, 9, 11, 12, 13, 14][i],
      uv: index === 5 ? 8 : [2, 3, 4, 4, 3, 2, 1][i],
      windKmh: index === 2 ? 36 : i === 0 ? 14 : 7,
      precipitationPercent: index === 8 ? 90 : 5,
      caution: index === 0 ? undefined : reason,
    })),
  }
}
