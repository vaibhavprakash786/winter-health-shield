import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import { analyze } from './api/engine'
vi.mock('./api/engine', () => ({
  analyze: vi.fn(async () => dashboardService.load('combined', 'Morning')),
}))
import { dashboardService, type DashboardResponse } from './api/dashboard'
import { timeline } from './api/timeline'
import { scenarioTime, type Scenario } from './data/dashboardScenarios'
import { useAccount } from './AccountProvider'
import { createHistory } from './api/notifications'

vi.mock('./AccountProvider', async original => ({
  ...await original<typeof import('./AccountProvider')>(), useAccount: vi.fn(),
}))
// Browser tests exercise Recharts. The daily summaries remain available without SVG.
vi.mock('./components/forecast/DailyForecastChart', () => ({ default: () => null }))
vi.mock('./components/dashboard/TemperatureChart', () => ({ default: () => null }))

function open(path = '/forecast', complete = true) {
  vi.stubGlobal('scrollTo', vi.fn())
  vi.mocked(useAccount).mockReturnValue({
    updateNotifications: vi.fn(),
    history: createHistory(),
    session: null, logout: vi.fn(), save: vi.fn(), register: vi.fn(), login: vi.fn(),
    profile: complete ? {
      name: 'Sam Example', city: 'Pune', age: 68, conditions: [], activity: 'Morning',
      notifications: { enabled: false },
    } : null,
  })
  render(<MemoryRouter initialEntries={[path]}><App initial={{ session: null, profile: null }} /></MemoryRouter>)
}

function select(value: Scenario) {
  vi.mocked(analyze).mockImplementationOnce(() => dashboardService.load(value, 'Morning'))
  fireEvent.click(screen.getByText('Refresh forecast'))
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const period = { issued: scenarioTime, start: '2026-12-19T05:00:00+05:30', end: '2026-12-20T10:00:00+05:30' }

it('calculates notice from issue time and recognizes active and expired periods', () => {
  expect(timeline(period, scenarioTime)).toBe('11 hours')
  expect(timeline(period, '2026-12-18T21:00:00+05:30')).toBe('11 hours')
  expect(timeline(period, period.start)).toBe('In progress')
  expect(timeline(period, period.end)).toBe('Expired')
})

it.each([{}, { ...period, start: 'bad' }, { ...period, end: period.start },
  { ...period, end: '2026-02-30T08:00:00Z' }, { ...period, start: '2026-12-19T05:00:00' },
  { ...period, issued: period.end }])('withholds invalid notice %j', input => {
  expect(timeline(input, scenarioTime)).toBe('Invalid timing')
})

it('offers profile setup and uninterrupted emergency access', () => {
  open('/forecast', false)
  expect(screen.getByText('Create profile').getAttribute('href')).toBe('/profile')
  expect(screen.getByRole('link', { name: /112/ }).getAttribute('href')).toBe('tel:112')
})

it('shows advance notice, separate fixture city, forecasts and precautions', async () => {
  open()
  expect(screen.getByRole('status').textContent).toContain('Loading')
  expect(await screen.findByText('11 hours')).toBeTruthy()
  expect(screen.getByText(/Profile city · Pune/)).toBeTruthy()
  expect(screen.getByText('Live lookup · Patna')).toBeTruthy()
  expect(screen.getByText(/Particle pollution is already high/)).toBeTruthy()
  expect(screen.getByText(/wear warm layers/)).toBeTruthy()
  expect(screen.getByText(/Longer bars mean higher pollution/)).toBeTruthy()
  expect(screen.getByText('265 · Poor')).toBeTruthy()
  expect(screen.getAllByRole('button', { name: /Dec/ })).toHaveLength(7)
  expect(screen.getByText(/6:00 am/i)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /20 Dec/ }))
  expect(screen.getByText(/20 Dec · Misty/)).toBeTruthy()
  expect(screen.getByText(/India National AQI forecast · 241/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /25 Dec/ }))
  expect(screen.getByText(/Hourly forecast unavailable/)).toBeTruthy()
})

it('refreshes forecasts across routes and limits the preview to five days', async () => {
  open('/dashboard')
  select('cold')
  const main = within(screen.getByRole('main'))
  await main.findByText('23 Dec')
  expect(main.queryByText('24 Dec')).toBeNull()
  fireEvent.click(main.getByText('Forecast and advisories'))
  expect(await main.findByRole('button', { name: /25 Dec/ })).toBeTruthy()
  expect(screen.getByText('Refresh forecast')).toBeTruthy()
  fireEvent.click(screen.getByText('Back to dashboard'))
  select('pollution')
  expect(await main.findByText('Poor air quality in Patna')).toBeTruthy()
})

it.each(['failed', 'missing', 'stale'] as const)('withholds forecasts for %s and recovers', async scenario => {
  open()
  select(scenario)
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain(scenario === 'stale' ? 'Outdated observations' : 'Data unavailable')
  expect(screen.queryByText('Suggested precautions')).toBeNull()
  expect(screen.queryByText('Seven-day temperature forecast')).toBeNull()
  fireEvent.click(screen.getByText('Retry'))
  expect(await screen.findByText('11 hours')).toBeTruthy()
})

it('ignores an older request that resolves after a scenario switch', async () => {
  const old = await dashboardService.load('combined', 'Morning')
  let resolve!: (data: DashboardResponse) => void
  vi.spyOn(dashboardService, 'load').mockReturnValueOnce(new Promise(done => { resolve = done }))
  open()
  select('routine')
  await screen.findByText('Routine awareness')
  await act(async () => resolve(old))
  expect(screen.getByText('Routine awareness')).toBeTruthy()
  expect(screen.queryByText('Elevated environmental concern')).toBeNull()
})

it('orders late detection after the start and labels other periods separately', async () => {
  const data = await dashboardService.load('combined', 'Morning')
  const advisory = { ...data.advisory!, start: '2026-12-18T17:30:00+05:30' }
  delete data.forecast![0]!.air
  vi.mocked(analyze).mockResolvedValueOnce({ ...data, advisory, warnings: [data.advisory!] })
  open()
  await screen.findByText('Active now')
  const events = screen.getByText('Issued').closest('ol')!
  expect(Array.from(events.querySelectorAll('time'), t => t.dateTime))
    .toEqual([advisory.start, advisory.issued, advisory.end])
  expect(screen.queryByText('Advance notice')).toBeNull()
  fireEvent.click(screen.getByText(/Other advisory periods/))
  expect(screen.getByText(/^Upcoming /)).toBeTruthy()
  expect(screen.getByText(/AQI is available for/)).toBeTruthy()
})

it('identifies expired advice and withholds planning controls', async () => {
  const data = await dashboardService.load('combined', 'Morning')
  vi.mocked(analyze).mockResolvedValueOnce({ ...data, meta: { ...data.meta, clock: period.end } })
  open()
  expect((await screen.findByRole('alert')).textContent).toContain('Expired')
  expect(screen.queryByLabelText('Usual start')).toBeNull()
})
