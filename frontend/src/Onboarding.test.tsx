import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import { createDemoServices, demoAccount } from './api/demo'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function start(path: string) {
  vi.stubGlobal('scrollTo', vi.fn(async () => {}))
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
}

const input = (label: string) => screen.getByLabelText<HTMLInputElement>(label)
const fill = (label: string, value: string) => fireEvent.change(input(label), { target: { value } })
const click = (text: string) => fireEvent.click(screen.getByText(text))
const demoText = 'x'.repeat(10)

it('isolates demo identities and removes saved information on logout', async () => {
  const { auth, profiles } = createDemoServices()
  const profile = {
    name: demoAccount.name, age: 64, city: 'Pune', conditions: [],
    activity: 'Morning', notifications: { enabled: false as const },
  }
  await auth.register(demoAccount)
  await profiles.save(profile)
  await auth.login({ email: 'other@example.com' })
  expect(profiles.get().profile).toBeNull()
  await profiles.save(profile)
  auth.logout()
  expect(auth.getSession()).toBeNull()
  expect(profiles.get().profile).toBeNull()
})

function basics() {
  fill('Full name', 'Sam Example')
  fill('Age', '70')
  fill('City', 'Pune')
  click('Continue')
}

it('discloses demo limits and identifies missing fields and privacy acknowledgement', () => {
  start('/register')
  expect(screen.getByText(/Use fictional details and a made-up password/)).toBeTruthy()
  click('Create demo account')
  expect(document.activeElement).toBe(input('Full name'))
  expect(input('Email address').getAttribute('aria-invalid')).toBe('true')
  expect(screen.getByText(/acknowledge the demo/)).toBeTruthy()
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
  click('Create demo account')
  expect(screen.getByText(/matching passwords/)).toBeTruthy()
  expect(screen.getByText(/valid demonstration email/)).toBeTruthy()
})

it('registers with no network call and prefills the temporary profile', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  start('/register')
  fill('Full name', 'Sam Example')
  fill('Email address', 'sam@example.com')
  fill('Password', demoText)
  fill('Confirm password', demoText)
  fireEvent.click(screen.getByRole('checkbox'))
  click('Create demo account')
  expect(input('Password').value).toBe('')
  expect(screen.getByText('Starting demo…')).toBeTruthy()
  await screen.findByRole('heading', { name: 'Health profile' })
  expect(input('Full name').value).toBe('Sam Example')
  expect(fetch).not.toHaveBeenCalled()
})

it('validates login and accepts fictional details', async () => {
  start('/login')
  fill('Email address', 'invalid')
  click('Sign in')
  expect(screen.getByText(/valid demonstration email/)).toBeTruthy()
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
  await screen.findByRole('heading', { name: 'Dashboard' })
  click('Health profile')
  click('Continue')
  click('Continue')
  expect(input(email).value).toBe('family@example.com')
})

it('resumes a completed demo and forgets the session and profile on logout', async () => {
  start('/login')
  click('Use demo account')
  await screen.findByLabelText('Age')
  expect(input('Full name').value).toBe('Asha Example')
  basics()
  click('Continue')
  click('Confirm and save')
  await screen.findByRole('heading', { name: 'Dashboard' })
  click('Switch demo account')
  click('Log in')
  click('Use demo account')
  await screen.findByRole('heading', { name: 'Dashboard' })
  fill('Demo scenario', 'cold')
  expect(input('Demo scenario').value).toBe('cold')
  click('Log out of demo')
  expect(screen.queryByText('Log out of demo')).toBeNull()
  expect(screen.queryByText(/Sam Example/)).toBeNull()
  click('Log in')
  click('Use demo account')
  await screen.findByLabelText('Age')
  expect(input('Age').value).toBe('')
  expect(input('City').value).toBe('')
  basics()
  click('Continue')
  click('Confirm and save')
  await screen.findByRole('heading', { name: 'Dashboard' })
  expect(input('Demo scenario').value).toBe('combined')
})
