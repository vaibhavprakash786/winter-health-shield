import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App, { routes } from './App'
import sample from '../public/mock/conditions.json'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function openRoute(path: string) {
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
}

it.each(routes)('renders $path with emergency access', ({ path, title }) => {
  openRoute(path)
  expect(screen.getByRole('heading').textContent).toBe(title)
  expect(screen.getByRole('link', { name: /112/ }).getAttribute('href')).toBe('tel:112')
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
