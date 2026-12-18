import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import { dashboardService } from './api/dashboard'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function open() {
  vi.stubGlobal('scrollTo', vi.fn())
  render(<MemoryRouter initialEntries={['/emergency']}><App initial={{ session: null, profile: null }} /></MemoryRouter>)
}

it('shows immediate public assistance without profile or environmental requests', () => {
  const load = vi.spyOn(dashboardService, 'load')
  open()
  const calls = screen.getAllByRole('link', { name: /112/ })
  expect(calls).toHaveLength(2)
  for (const link of calls) expect(link.getAttribute('href')).toBe('tel:112')
  expect(screen.getByText(/Shortness of breath/)).toBeTruthy()
  expect(screen.getByText(/Do not wait/)).toBeTruthy()
  expect(screen.getByText(/American Heart Association/)).toBeTruthy()
  expect(screen.getByText(/Government of India/)).toBeTruthy()
  expect(load).not.toHaveBeenCalled()
})

it('encodes the place as a single query and refuses email addresses', () => {
  open()
  const input = screen.getByLabelText('City or area')
  expect(screen.queryByText('Search Google Maps')).toBeNull()
  fireEvent.change(input, { target: { value: 'Jammu & Kashmir' } })
  const link = screen.getByText('Search Google Maps')
  expect(link.getAttribute('href')).toBe(
    'https://www.google.com/maps/search/?api=1&query=Hospitals%20in%20Jammu%20%26%20Kashmir')
  expect(link.getAttribute('rel')).toContain('noreferrer')
  fireEvent.change(input, { target: { value: 'private@example.com' } })
  expect(screen.queryByText('Search Google Maps')).toBeNull()
})
