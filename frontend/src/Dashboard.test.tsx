import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import { analyze } from './api/engine'
vi.mock('./api/engine', () => ({
  analyze: vi.fn(async () => dashboardService.load('combined', 'Morning')),
}))
import { category, dashboardService } from './api/dashboard'
import { useAccount } from './AccountProvider'
import { createHistory } from './api/notifications'
import type { HealthProfile } from './api/profile'
import type { Scenario } from './data/dashboardScenarios'

// Chrome covers the SVG layout. jsdom checks the equivalent daily summaries.
vi.mock('./components/dashboard/TemperatureChart', () => ({ default: () => null }))

vi.mock('./AccountProvider', async importOriginal => ({
  ...await importOriginal<typeof import('./AccountProvider')>(),
  useAccount: vi.fn(),
}))

const profile: HealthProfile = {
  name: 'Sam Example', age: 72, city: 'Pune', activity: 'Morning',
  conditions: [], notifications: { enabled: false },
}

function open(saved: HealthProfile | null = profile) {
  vi.stubGlobal('scrollTo', vi.fn())
  vi.mocked(useAccount).mockReturnValue({
    updateNotifications: vi.fn(),
    history: createHistory(),
    session: { email: 'sam@example.com', name: 'Sam Example' }, profile: saved, logout: vi.fn(), login: vi.fn(), register: vi.fn(), save: vi.fn(),
  })
  render(<MemoryRouter initialEntries={['/dashboard']}><App initial={{ session: null, profile: null }} /></MemoryRouter>)
}

function choose(value: Scenario) {
  vi.mocked(analyze).mockImplementationOnce(() => dashboardService.load(value, 'Morning'))
  fireEvent.click(screen.getByText('Refresh forecast'))
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('offers onboarding and emergency access without a completed profile', () => {
  open(null)
  expect(screen.getByText('Create profile').getAttribute('href')).toBe('/profile')
  expect(screen.getByText('Call 112 in India').getAttribute('href')).toBe('tel:112')
  expect(screen.queryByRole('meter')).toBeNull()
})

it('opens and dismisses compact navigation with the keyboard', () => {
  open(null)
  const button = screen.getByRole('button', { name: 'Menu' })
  fireEvent.click(button)
  expect(button.getAttribute('aria-expanded')).toBe('true')
  fireEvent.keyDown(screen.getByRole('navigation'), { key: 'Escape' })
  expect(button.getAttribute('aria-expanded')).toBe('false')
  expect(document.activeElement).toBe(button)
})

it.each([
  [0, 'Good'], [50, 'Good'], [51, 'Satisfactory'], [100, 'Satisfactory'],
  [101, 'Moderate'], [200, 'Moderate'], [201, 'Poor'], [300, 'Poor'],
  [301, 'Very Poor'], [400, 'Very Poor'], [401, 'Severe'], [500, 'Severe'],
  [-1, undefined], [501, undefined], [10.5, undefined],
] as const)('classifies India National AQI %s', (value, expected) => {
  expect(category(value, 'India National AQI')).toBe(expected)
  expect(category(value, 'unknown')).toBeUndefined()
})

it('distinguishes profile city and fixture, shows advice, observations and five-day lows', async () => {
  open()
  expect(screen.getByRole('status').textContent).toContain('Loading')
  expect(screen.getByText(/Hello, Sam Example/).textContent).toContain('Pune')
  expect(await screen.findByText(/Live lookup · Patna/)).toBeTruthy()
  expect(screen.getByText(/Your outdoor preference/).textContent).toContain('Morning')
  expect(screen.getByText('9°C')).toBeTruthy()
  expect(screen.getByText(/Feels like 6°C/)).toBeTruthy()
  expect(screen.getByRole('meter').getAttribute('aria-valuetext')).toBe('254 · Poor')
  expect(screen.getByText(/Cold spell ahead/)).toBeTruthy()
  expect(screen.getByText(/warm layers/)).toBeTruthy()
  expect(screen.getByText('23 Dec')).toBeTruthy()
  expect(screen.getByText('4°C')).toBeTruthy()
  expect(screen.getByText('Notifications disabled')).toBeTruthy()
  expect(screen.getByText('Not disclosed')).toBeTruthy()
  expect(screen.getByText('View full plan').getAttribute('href')).toBe('/sunlight')
  expect(screen.getByRole('heading', { name: 'Advisory History' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'View History' })).toBeTruthy()
  fireEvent.click(screen.getByText('Edit profile'))
  expect(screen.getByLabelText<HTMLInputElement>('Age').value).toBe('72')
})

it('shows requested notifications without implying delivery', () => {
  open({ ...profile, notifications: { enabled: true, consent: true } })
  expect(screen.getByText('Family sharing enabled')).toBeTruthy()
  expect(screen.getByText(/Contact information not provided/)).toBeTruthy()
  expect(screen.getByText(/No messages are sent/)).toBeTruthy()
})

it('switches scenarios without carrying old readings into loading or missing states', async () => {
  open()
  choose('routine')
  expect(await screen.findByText('Routine awareness')).toBeTruthy()
  choose('cold')
  expect(await screen.findByText(/Two unusually cold/)).toBeTruthy()
  choose('pollution')
  expect(await screen.findByText('Poor air quality in Patna')).toBeTruthy()
  choose('missing')
  expect(screen.queryByRole('meter')).toBeNull()
  expect(await screen.findByText('Data unavailable')).toBeTruthy()
  expect(screen.queryByText('Suggested precautions')).toBeNull()
  choose('stale')
  expect(await screen.findByRole('heading', { name: 'Outdated observations' })).toBeTruthy()
  expect(screen.getAllByText(/Observed 17 Dec/)).toHaveLength(2)
  expect(screen.queryByText('Suggested precautions')).toBeNull()
  expect(screen.queryByText(/Five-day lows/)).toBeNull()
})

it('recovers from a simulated request failure', async () => {
  open()
  choose('failed')
  fireEvent.click(await screen.findByText('Retry'))
  expect(await screen.findByText('Suggested precautions')).toBeTruthy()
})
