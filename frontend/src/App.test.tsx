import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App, { routes } from './App'
import sample from '../public/mock/conditions.json'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function openRoute(path: string) {
  vi.stubGlobal('scrollTo', vi.fn())
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
}

it.each(routes)('renders $path with emergency access', ({ path, title }) => {
  openRoute(path)
  expect(screen.getByRole('heading', { level: 1 }).textContent)
    .toBe(path === '/' ? 'Your morning walk, an hour or two later?' : title)
  const header = within(screen.getByRole('banner'))
  expect(header.getByRole('link', { name: /112/ }).getAttribute('href')).toBe('tel:112')
  if (['/profile', '/dashboard', '/forecast', '/family', '/emergency'].includes(path)) {
    expect(screen.getByRole('link', { current: 'page' }).textContent).toBe(title)
  }
})

it('explains the prototype and identifies both simulated previews', () => {
  openRoute('/')
  expect(screen.getByText(/Compare temperatures/)).toBeTruthy()
  expect(screen.getByText('Simulated')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /10 am/ }))
  expect(screen.getByText(/warmer than 6 am/)).toBeTruthy()
  expect(screen.getByText(/Simulated example · Fictional profile/)).toBeTruthy()
  expect(screen.getByText(/does not diagnose medical conditions/)).toBeTruthy()
  expect(screen.queryByRole('link', { name: 'Dashboard' })).toBeNull()
})

it.each([['Get started', 'Register'], ['Log in', 'Log in']])('opens %s', async (label, heading) => {
  openRoute('/')
  fireEvent.click(within(screen.getByRole('banner')).getByText(label))
  expect(await screen.findByRole('heading', { name: heading })).toBeTruthy()
})

it('links to existing sections and registration from the hero and final invitation', () => {
  openRoute('/')
  for (const link of screen.getAllByRole('link', { name: /Features|How it works|Skip to content|View sample advisory/ })) {
    expect(document.querySelector((link as HTMLAnchorElement).hash)).toBeTruthy()
  }
  const actions = within(screen.getByRole('main')).getAllByRole('link', { name: 'Get started' })
  expect(actions.map(link => link.getAttribute('href'))).toEqual(['/register', '/register'])
})

it('opens the mobile menu and restores focus on Escape', () => {
  openRoute('/')
  const toggle = screen.getByRole('button', { name: 'Menu' })
  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  fireEvent.keyDown(screen.getByText('Log in'), { key: 'Escape' })
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(document.activeElement).toBe(toggle)
})

it('handles missing routes', () => {
  openRoute('/unknown')
  expect(screen.getByText('Page not found')).toBeTruthy()
})

it('labels simulated and stale readings with scale and timestamp', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(sample)))
  openRoute('/dev/conditions')
  expect(screen.getByText(/Loading sample/)).toBeTruthy()
  expect(await screen.findByText('Outdated sample')).toBeTruthy()
  expect(screen.getByText(/Simulated data/)).toBeTruthy()
  expect(screen.getByText(/India National AQI 135/)).toBeTruthy()
  expect(screen.getByText(/IST$/).getAttribute('datetime')).toBe(sample.observedAt)
})

it.each([Response.json({ ...sample, aqi: null }), new Response(null, { status: 503 })])(
  'reports unavailable conditions for incomplete or failed responses', async response => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response))
    openRoute('/dev/conditions')
    expect(await screen.findByText('Conditions unavailable.')).toBeTruthy()
    expect(screen.queryByText(/°C/)).toBeNull()
  },
)
