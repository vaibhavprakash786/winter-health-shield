import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import { analyze } from './api/engine'
vi.mock('./api/engine', () => ({
  analyze: vi.fn(async () => dashboardService.load('combined', 'Morning')),
}))
vi.mock('./api/account', () => ({
  account: vi.fn(async (action, input) => ({
    session: { name: input?.name ?? 'Sam Example', email: 'sam@example.com' },
    profile: action === 'profile' ? input : null,
  })),
}))
import { dashboardService } from './api/dashboard'

vi.mock('./components/dashboard/TemperatureChart', () => ({ default: () => null }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function open(path: string) {
  vi.stubGlobal('scrollTo', vi.fn())
  render(<MemoryRouter initialEntries={[path]}><App initial={{ session: path === '/profile' ? { name: 'Sam Example', email: 'sam@example.com' } : null, profile: null }} /></MemoryRouter>)
}

const click = (text: string) => fireEvent.click(screen.getByText(text))
const field = (label: string | RegExp) => screen.getByLabelText<HTMLInputElement>(label)
const fill = (label: string, value: string) => fireEvent.change(field(label), { target: { value } })
const address = 'Family contact email (optional)'
const authorize = () => field(/I authorize/)
const toggle = 'Enable family notifications'

async function family(incomplete = false) {
  open('/profile')
  fill('Full name', 'Sam Example')
  fill('City', 'Pune')
  fill('Age', '68')
  click('Continue')
  click('Diabetes')
  click('Continue')
  if (incomplete) {
    click(toggle)
    fireEvent.click(field(/I consent/))
  }
  click('Confirm and save')
  fireEvent.click(await screen.findByText('View family care', {}, { timeout: 3000 }))
}

async function add() {
  click(toggle)
  fill(address, 'family@example.com')
  fireEvent.click(authorize())
  click('Save preferences')
  await screen.findByText('Preferences saved.')
}

it('offers onboarding without a profile', () => {
  open('/family')
  expect(screen.getByText('Create profile').getAttribute('href')).toBe('/profile')
  expect(screen.queryByText('Preview email')).toBeNull()
})

it('shows an incomplete preference without offering a recipient preview', async () => {
  await family(true)
  expect(screen.getByText(/No recipient configured/)).toBeTruthy()
  expect(screen.queryByText('Preview email')).toBeNull()
  click('Revoke consent')
  await screen.findByText('Notifications disabled')
})

it('validates contact and consent, requires fresh consent for edits and removes the contact', async () => {
  await family()
  expect(field(toggle).checked).toBe(false)
  click(toggle)
  fill(address, 'bad@')
  click('Save preferences')
  expect(screen.getByText(/valid email address/)).toBeTruthy()
  expect(screen.getByText(/Give consent/)).toBeTruthy()
  fill(address, 'family@example.com')
  fireEvent.click(authorize())
  click('Save preferences')
  await screen.findByText('Preferences saved.')
  fill(address, 'new@example.com')
  expect(authorize().checked).toBe(false)
  expect(screen.queryByText('Preview email')).toBeNull()
  fireEvent.click(authorize())
  click('Save preferences')
  await screen.findByText(/Unverified contact · new@example.com/)
  click('Remove contact and revoke consent')
  await screen.findByText('Notifications disabled')
  click(toggle)
  expect(field(address).value).toBe('')
  expect(authorize().checked).toBe(false)
})

it('keeps dashboard, profile and family preferences synchronized without losing health fields', async () => {
  await family()
  await add()
  click('Dashboard')
  expect(screen.getByText(/Contact configured/)).toBeTruthy()
  click('Edit profile')
  expect(field('City').value).toBe('Pune')
  click('Continue')
  expect(field('Diabetes').checked).toBe(true)
  click('Continue')
  expect(field(address).value).toBe('family@example.com')
  fill(address, 'other@example.com')
  fireEvent.click(field(/I consent/))
  click('Confirm and save')
  fireEvent.click(await screen.findByText('View family care', {}, { timeout: 3000 }))
  expect(field(address).value).toBe('other@example.com')
  click(toggle)
  click('Save preferences')
  await screen.findByText('Notifications disabled')
  click('Dashboard')
  expect(screen.getByText('Notifications disabled')).toBeTruthy()
})

it('revokes saved authorization when consent is withdrawn and saved', async () => {
  await family()
  await add()
  fireEvent.click(authorize())
  expect(field(toggle).checked).toBe(false)
  expect(screen.getByText(/Saving will remove/)).toBeTruthy()
  click('Save preferences')
  await screen.findByText('Notifications disabled')
  expect(screen.queryByText(/family@example.com/)).toBeNull()
  expect(screen.queryByText('Preview email')).toBeNull()
})

it('previews only environmental details and records no delivery', async () => {
  vi.stubGlobal('fetch', vi.fn())
  await family()
  expect(screen.getByText(/No previews yet/)).toBeTruthy()
  await add()
  fireEvent.click(await screen.findByText('Preview email'))
  const email = screen.getByRole('article')
  expect(email.textContent).toContain('family@example.com')
  expect(email.textContent).toContain('Cold spell ahead')
  expect(email.textContent).not.toMatch(/Diabetes|Sam Example|delivered|successfully sent/i)
  expect(screen.getByText('Email · Preview only')).toBeTruthy()
  vi.mocked(analyze).mockImplementationOnce(() => dashboardService.load('routine', 'Morning'))
  click('Refresh forecast')
  expect(screen.queryByRole('article')).toBeNull()
  fireEvent.click(await screen.findByText('Preview email'))
  expect(within(screen.getByRole('article')).getByText(/mild winter/)).toBeTruthy()
  expect(fetch).not.toHaveBeenCalled()
  expect(screen.getByText('Open email app').getAttribute('href')).toContain('mailto:family@example.com')
  click('Log out')
  await screen.findByText('Indian city')
  expect(screen.queryByText(/family@example.com/)).toBeNull()
})

it.each(['missing', 'failed', 'stale'])('withholds %s previews while keeping emergency access', async scenario => {
  await family()
  await add()
  vi.mocked(analyze).mockImplementationOnce(() => dashboardService.load(scenario as 'stale' | 'missing' | 'failed', 'Morning'))
  click('Refresh forecast')
  await screen.findByRole('alert')
  expect(screen.queryByText('Preview email')).toBeNull()
  click('Emergency assistance')
  expect(screen.getByText(/suspect a heart attack/)).toBeTruthy()
  expect(field('City or area').value).toBe('Pune')
  expect(screen.getByText('Search Google Maps').getAttribute('href')).toBe(
    'https://www.google.com/maps/search/?api=1&query=Hospitals%20in%20Pune')
})
