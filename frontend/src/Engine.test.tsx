import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { category, dashboardService } from './api/dashboard'
import { analyze } from './api/engine'
import Outing from './components/forecast/Outing'
import FamilyNote from './components/forecast/FamilyNote'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('copies only on request and preserves the simulation label in Hindi', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  render(<FamilyNote date="2026-12-19T00:00:00+05:30" usual="06:00" alternative="12:00" />)
  fireEvent.click(screen.getByText(/Family note/))
  fireEvent.change(screen.getByLabelText('Note language'), { target: { value: 'hi' } })
  expect(writeText).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Copy note'))
  await screen.findByText('Copied. Nothing was sent.')
  expect(writeText).toHaveBeenCalledWith(expect.stringContaining('सिर्फ़ उदाहरण'))
  writeText.mockRejectedValueOnce(new Error('Denied'))
  fireEvent.click(screen.getByText('Copy note'))
  await screen.findByText(/copy it manually/)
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
  await expect(analyze(new AbortController().signal)).rejects.toThrow('Live lookup failed')
  expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({})
})

it('explains overlap, conflicting readings and missing forecasts without implying a match', async () => {
  const data = await dashboardService.load('combined', 'Morning')
  const advisory = data.advisory!
  const day = { ...data.forecast![0]!, hourly: [
    { at: '2026-12-19T06:00:00+05:30', temperatureC: 6, pm25: 50 },
    { at: '2026-12-19T07:00:00+05:30', temperatureC: 8, pm25: 80 },
    { at: '2026-12-19T08:00:00+05:30', temperatureC: 9 },
  ] }
  render(<Outing day={day} advisory={advisory} clock={data.meta.clock} />)
  expect(screen.getByText(/Both walks overlap/)).toBeTruthy()
  expect(screen.getByText(/warmer start also has higher/)).toBeTruthy()
  expect(screen.getByText(/No measured start/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Alternative'), { target: { value: '2' } })
  expect(screen.getByText(/Missing PM2.5 prevents/)).toBeTruthy()
})

it('normalizes city labels and preserves zero while withholding missing temperatures', async () => {
  const meta = { simulated: false, clock: '2026-12-19T00:00:00Z', city: ' new  DELHI ' }
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  for (const temperatureC of [0, null]) {
    fetch.mockResolvedValueOnce(Response.json({ meta, weather: { temperatureC } }))
    const result = await analyze(new AbortController().signal)
    expect(result.meta.city).toBe('New Delhi')
    expect(result.weather?.temperatureC).toBe(temperatureC ?? undefined)
  }
})
