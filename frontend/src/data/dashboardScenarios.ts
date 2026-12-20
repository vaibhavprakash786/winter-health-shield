export const scenarios = {
  combined: 'Cold and pollution',
  routine: 'Routine conditions',
  cold: 'Upcoming cold spell',
  pollution: 'Poor air quality',
  missing: 'Missing observations',
  failed: 'Request failure',
  stale: 'Outdated observations',
}

export type Scenario = keyof typeof scenarios

export const tips = {
  layers: 'If you go out in the cold, wear warm layers, gloves and a hat.',
  clock: 'Consider postponing early outdoor plans during unusual cold.',
  air: 'When air quality is poor, consider reducing strenuous outdoor activity.',
  care: 'Follow the guidance your clinician has given you.',
  check: 'Check local weather and air quality before heading out.',
}

export const scenarioTime = '2026-12-18T18:00:00+05:30'
export const observation = '2026-12-18T17:45:00+05:30'
export const oldObservation = '2026-12-17T06:00:00+05:30'
export const forecastDates = [19, 20, 21, 22, 23, 24, 25].map(day => `2026-12-${day}T00:00:00+05:30`)

// Fictional forecast samples, independent of observed readings.
export const futureAir = {
  polluted: [265, 241, 208, 182, 176, 140, 125],
  clear: [55, 49, 62, 73, 81, 59, 51],
}
export const dailyWeather = {
  cold: {
    highs: [14, 16, 18, 20, 21, 22, 22],
    descriptions: ['Dense fog', 'Misty', 'Cloudy', 'Clear', 'Hazy', 'Clear', 'Sunny'],
    hours: [[4, 8, 14, 10], [5, 10, 16, 12]],
  },
  mild: {
    highs: [23, 24, 22, 24, 25, 24, 23],
    descriptions: ['Partly cloudy', 'Clear', 'Cloudy', 'Sunny', 'Hazy', 'Clear', 'Sunny'],
    hours: [[12, 17, 23, 18], [13, 18, 24, 19]],
  },
}
// Fictional start-time concentrations in micrograms per cubic metre.
export const sampleParticles: Record<string, number[][]> = {
  combined: [[107, 118, 82, 102], [99, 101, 78, 92]],
  cold: [[28, 26, 24, 29], [23, 26, 24, 27]],
  pollution: [[110, 121, 125, 127], [100, 105, 112, 119]],
  routine: [[22, 24, 19, 23], [21, 17, 22, 24]],
}
export const hoursIST = ['06', '10', '14', '18']

const mild = {
  temperatureC: 17, feelsLike: 16, description: 'Partly cloudy', humidity: 61, wind: 6,
  lows: [12, 13, 11, 13, 14, 13, 12], coldSpell: false,
}
const cold = {
  temperatureC: 9, feelsLike: 6, description: 'Cold and misty', humidity: 82, wind: 14,
  lows: [4, 5, 8, 10, 11, 12, 12], coldSpell: true,
}
const clear = { aqi: 48, pm25: 29, outlook: futureAir.clear }
const polluted = { aqi: 254, pm25: 107, outlook: futureAir.polluted }

interface Fixture {
  weather: typeof mild
  air: typeof clear
  level: 'Routine awareness' | 'Environmental caution' | 'Elevated environmental concern'
  title: string
  explanation: string
  factors: string[]
  precautions: (keyof typeof tips)[]
}

export const fixtures: Record<Exclude<Scenario, 'missing' | 'failed' | 'stale'>, Fixture> = {
  combined: {
    weather: cold, air: polluted, level: 'Elevated environmental concern',
    title: 'Cold spell ahead with poor air quality',
    explanation: 'A low of 4°C is forecast for 19 December. Particle pollution is already high in Patna.',
    factors: ['Cold mornings', 'Poor air quality'], precautions: ['clock', 'air', 'layers', 'care'],
  },
  cold: {
    weather: cold, air: clear, level: 'Environmental caution',
    title: 'Two unusually cold mornings ahead',
    explanation: 'Morning lows could reach 4°C on 19 December and 5°C the next day.',
    factors: ['Low temperatures', 'Cold wind'], precautions: ['layers', 'clock', 'care'],
  },
  pollution: {
    weather: mild, air: polluted, level: 'Environmental caution',
    title: 'Poor air quality in Patna',
    explanation: 'Particle pollution is elevated. Check for updates before outdoor activity.',
    factors: ['Elevated PM2.5'], precautions: ['air', 'check', 'care'],
  },
  routine: {
    weather: mild, air: clear, level: 'Routine awareness',
    title: 'Plan for a mild winter morning',
    explanation: 'The sample forecast shows a low of 12°C with no cold spell indicated.',
    factors: ['Mild temperatures', 'Lower particle levels'], precautions: ['check', 'care'],
  },
}
