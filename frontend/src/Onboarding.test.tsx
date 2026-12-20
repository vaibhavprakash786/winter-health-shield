import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
vi.mock('./api/account', () => ({
  account: vi.fn(async (action, input) => ({
    session: { name: input?.name ?? 'Sam Example', email: 'sam@example.com' },
    profile: action === 'profile' ? input : null,
  })),
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function start(path: string) {
  vi.stubGlobal('scrollTo', vi.fn(async () => {}))
  render(<MemoryRouter initialEntries={[path]}><App initial={{ session: path === '/profile' ? { name: 'Sam Example', email: 'sam@example.com' } : null, profile: null }} /></MemoryRouter>)
}

const input = (label: string) => screen.getByLabelText<HTMLInputElement>(label)
const fill = (label: string, value: string) => fireEvent.change(input(label), { target: { value } })
const click = (text: string) => fireEvent.click(screen.getByText(text))
const demoText = 'x'.repeat(10)

function basics() {
  fill('Full name', 'Sam Example')
  fill('Age', '70')
  fill('City', 'Pune')
  click('Continue')
}

it('discloses local storage and identifies missing fields and privacy acknowledgement', () => {
  start('/register')
  expect(screen.getByText(/Your account and profile are saved/)).toBeTruthy()
  click('Create account')
  expect(document.activeElement).toBe(input('Full name'))
  expect(input('Email address').getAttribute('aria-invalid')).toBe('true')
  expect(screen.getByText(/acknowledge the privacy/)).toBeTruthy()
  expect(screen.getByText(/at least 8/)).toBeTruthy()
})

it('checks email and matching passwords and toggles each field separately', () => {
  start('/register')
  fill('Email address', 'bad@')
  fill('Password', demoText)
  fill('Confirm password', demoText + 'y')
  fireEvent.click(screen.getByLabelText('Show password'))
  expect(input('Password').type).toBe('text')
  expect(input('Confirm password').type).toBe('password')
  fireEvent.click(screen.getByLabelText('Hide password'))
  fireEvent.click(screen.getByLabelText('Show confirm password'))
  expect(input('Confirm password').type).toBe('text')
  click('Create account')
  expect(screen.getByText(/matching passwords/)).toBeTruthy()
  expect(screen.getByText(/valid email/)).toBeTruthy()
})

it('submits a password and prefills the saved account name', async () => {
  const { account } = await import('./api/account')
  start('/register')
  fill('Full name', 'Sam Example')
  fill('Email address', 'sam@example.com')
  fill('Password', demoText)
  fill('Confirm password', demoText)
  fireEvent.click(screen.getByRole('checkbox'))
  click('Create account')
  expect(screen.getByText('Please wait…')).toBeTruthy()
  await screen.findByRole('heading', { name: 'Health profile' })
  expect(input('Full name').value).toBe('Sam Example')
  expect(account).toHaveBeenCalledWith('register', expect.objectContaining({ password: demoText }))
})

it('validates login and submits credentials', async () => {
  start('/login')
  fill('Email address', 'invalid')
  click('Sign in')
  expect(screen.getByText(/valid email/)).toBeTruthy()
  expect(screen.getByText(/at least 8/)).toBeTruthy()
  fill('Email address', 'sam@example.com')
  fill('Password', demoText)
  click('Sign in')
  expect(await screen.findByLabelText('Age')).toBeTruthy()
})

it('validates basics, preserves previous steps and enforces exclusive health choices', () => {
  start('/profile')
  fill('Age', '-1')
  click('Continue')
  expect(screen.getByText(/whole years/)).toBeTruthy()
  expect(screen.getByText(/Enter a city/)).toBeTruthy()
  basics()
  click('Diabetes')
  click('Previous heart attack')
  click('Back')
  expect(input('Age').value).toBe('70')
  expect(input('City').value).toBe('Pune')
  click('Continue')
  expect(input('Diabetes').checked).toBe(true)
  expect(input('Previous heart attack').checked).toBe(true)
  click('No known conditions')
  expect(input('Diabetes').checked).toBe(false)
  click('Prefer not to disclose')
  expect(input('No known conditions').checked).toBe(false)
  click('High blood pressure')
  expect(input('Prefer not to disclose').checked).toBe(false)
})

it('requires renewed consent after contact changes and saves preferences', async () => {
  start('/profile')
  basics()
  click('Continue')
  expect(input('Enable family notifications').checked).toBe(false)
  click('Enable family notifications')
  const email = 'Family contact email (optional)'
  fill(email, 'invalid')
  click('Confirm and save')
  expect(screen.getByText(/valid email or leave/)).toBeTruthy()
  expect(screen.getByText(/Consent is required/)).toBeTruthy()
  const consent = screen.getByLabelText<HTMLInputElement>(/I consent/)
  fireEvent.click(consent)
  fill(email, 'family@example.com')
  expect(consent.checked).toBe(false)
  fireEvent.click(consent)
  click('Back')
  click('Continue')
  expect(input(email).value).toBe('family@example.com')
  click('Confirm and save')
  await screen.findByRole('heading', { name: 'Dashboard' }, { timeout: 3000 })
  click('Health profile')
  click('Continue')
  click('Continue')
  expect(input(email).value).toBe('family@example.com')
})

it('redirects unauthenticated profile access to login', async () => {
  vi.stubGlobal('scrollTo', vi.fn())
  render(<MemoryRouter initialEntries={['/profile']}><App initial={{ session: null, profile: null }} /></MemoryRouter>)
  expect(await screen.findByText('Sign in')).toBeTruthy()
})
