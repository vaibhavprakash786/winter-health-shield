import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { familyPlan, fromDashboard, opportunity, range, warning } from './api/sunlight'
import { example } from './data/sunlightScenarios'
import { PlanView } from './pages/SunlightPage'

afterEach(cleanup)

it('shows a nominated hour in IST with UV guidance and keyboard controls', () => {
  const plan = example(0)
  const hour = opportunity(plan).hour!
  expect(range({ at: '2026-12-20T05:30:00Z' })).toBe(range(hour))
  expect(range(hour)).toMatch(/11:00.*12:00.*IST/)
  render(<MemoryRouter><PlanView plan={plan} /></MemoryRouter>)
  expect(screen.getByText('Favourable daylight opportunity')).toBeTruthy()
  expect(screen.getAllByText(/seek shade/).length).toBeGreaterThan(0)
  const buttons = screen.getAllByRole('button', { pressed: false })
  fireEvent.click(buttons[0]!)
  expect(buttons[0]!.getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByLabelText('Compare with another hour')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Return to dashboard' }).getAttribute('href')).toBe('/dashboard')
})

it.each([
  [1, 'pollution'], [2, 'winds'], [3, 'Cloudy'], [4, 'air quality'], [5, 'High UV'],
  [6, 'Outdated'], [7, 'No remaining daylight'], [8, 'Rain'], [9, 'Sunshine information'],
  [10, 'No suitable'],
] as const)('withholds suggestions and sharing in scenario %i', (index, text) => {
  const plan = example(index)
  expect(opportunity(plan).message).toContain(text)
  expect(familyPlan(plan)).toBe('')
})

it('blocks partial overlaps, missing measurements and invalid advisory times', () => {
  const plan = example(0)
  const hour = opportunity(plan).hour!
  const w = { start: '2026-12-20T11:59:00+05:30', end: '2026-12-20T12:30:00+05:30', title: 'Cold warning' }
  plan.warnings.push(w)
  expect(warning(plan, hour)).toBe(w.title)
  expect(opportunity(plan).hour).toBeUndefined()
  w.start = 'unknown'
  expect(familyPlan(plan)).toBe('')
  plan.warnings = []
  for (const key of ['uv', 'pm25', 'usAqi', 'feelsLike', 'windKmh', 'precipitationPercent', 'cloudPercent', 'sunshineMinutes'] as const) {
    expect(opportunity({ ...plan, hours: [{ ...hour, [key]: undefined }] }).hour).toBeUndefined()
  }
})

it('does not substitute current or daily observations for missing hourly readings', () => {
  const { meta, hours, issued } = example(0)
  const at = hours[0]!.at
  const plan = fromDashboard({ meta: { ...meta, simulated: false }, forecastIssued: issued,
    air: { observedAt: at, aqi: 45, scale: 'US AQI' },
    forecast: [{ at, date: '20 Dec', lowC: 9, hourly: [{ at, temperatureC: 17, pm25: 20 }] }] })
  expect(plan.hours[0]?.usAqi).toBeUndefined()
  expect(plan.hours[0]?.sunshineMinutes).toBeUndefined()
  expect(familyPlan(plan)).toBe('')
})

it('copies only public fields with a demonstration label', async () => {
  const plan = example(0)
  plan.reason = 'Private profile text'
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  try {
    render(<MemoryRouter><PlanView plan={plan} /></MemoryRouter>)
    fireEvent.click(screen.getByText('Copy daylight plan for family'))
    expect(await screen.findByRole('status')).toBeTruthy()
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('DEMONSTRATION ONLY'))
    expect(familyPlan(plan)).not.toContain('Private')
  } finally {
    Reflect.deleteProperty(navigator, 'clipboard')
  }
})
