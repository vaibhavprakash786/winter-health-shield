import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { category, dashboardService } from './api/dashboard'
import { analyze } from './api/engine'
import Outing from './components/forecast/Outing'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('classifies the US scale independently', () => {
  expect([0, 50, 51, 101, 151, 201, 301, 500, 501, -1, 5.5].map(n => category(n, 'US AQI')))
    .toEqual(['Good', 'Good', 'Moderate', 'Unhealthy for Sensitive Groups', 'Unhealthy',
      'Very Unhealthy', 'Hazardous', 'Hazardous', undefined, undefined, undefined])
})

it('compares partial overlap, excludes past hours and swaps duplicate choices', async () => {
  const d = await dashboardService.load('combined', 'Morning')
  const day = d.forecast![0]!
  render(<Outing day={day} clock={day.hourly![0]!.at}
    advisory={{ ...d.advisory!, end: '2026-12-19T10:12:00+05:30' }} />)
  expect(screen.queryByText('06:00')).toBeNull()
  expect(screen.getByText('12 of 30 min in advisory')).toBeTruthy()
  expect(screen.getByText('0 of 30 min in advisory')).toBeTruthy()
  expect(screen.getByText('Alternative starts 6°C warmer')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Alternative'), { target: { value: '0' } })
  expect(screen.getByText('Alternative starts 6°C cooler')).toBeTruthy()
})

it('excludes identity and contact fields and never substitutes samples on live failure', async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: false })
  vi.stubGlobal('fetch', fetch)
  await expect(analyze('live', {
    name: 'Example', age: 72, conditions: [], city: 'Pune', activity: 'Morning',
    notifications: { enabled: true, consent: true, email: 'example@example.com' },
  }, new AbortController().signal)).rejects.toThrow('Analysis failed')
  expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({
    city: 'Pune', mode: 'live', countryCode: 'IN', profile: { age: 72, conditions: [], activity: 'Morning' },
  })
})
