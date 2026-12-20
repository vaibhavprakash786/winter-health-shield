import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { type DashboardResponse } from './api/dashboard'
import { conditions, recommend } from './wardrobe/guidance'
import { compare } from './wardrobe/compare'
import { Warnings } from './wardrobe/LayerCards'
import { preview } from './wardrobe/image'
import { remoteForOnePhoto, reviewLabel } from './wardrobe/recognition'
import Scanner from './wardrobe/Scanner'

const clock = '2026-12-20T07:00:00+05:30'
const next = '2026-12-20T09:00:00+05:30'
const data: DashboardResponse = {
  meta: { clock, city: 'Patna', source: 'Test', simulated: true, freshness: 'recent' },
  weather: { temperatureC: 17, feelsLike: 10, observedAt: clock, wind: 21, humidity: 80, description: 'Windy' },
  forecast: [{ at: clock, date: '20 Dec', lowC: 8, hourly: [
    { at: next, temperatureC: 12 }, { at: '2026-12-20T14:00:00+05:30', temperatureC: 24 },
  ] }],
  warnings: [{ id: 'cold', title: 'Cold winds', start: clock, end: next, explanation: 'Example' }],
}
const current = conditions(data, 'Now', false)

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('uses feels-like, wind, humidity and a later drop without replacing warnings', () => {
  const advice = recommend(current)
  expect(advice.layers.map(l => l.garment)).toEqual(expect.arrayContaining(['Thermal innerwear', 'Wind-resistant jacket']))
  expect(advice.reasons.join(' ')).toMatch(/drop to 12.*Humidity/)
  render(<MemoryRouter><Warnings advice={advice} clock={clock} /></MemoryRouter>)
  expect(screen.getByText(/Cold winds/)).toBeTruthy()
})

it('selects actual IST hours without borrowing current wind or humidity', () => {
  expect(conditions(data, 'Morning', false)).toEqual(conditions(data, next, false))
  const warm = conditions(data, 'Afternoon', false)
  expect(warm.temperatureC).toBe(24)
  expect(warm.wind).toBeUndefined()
  expect(warm.humidity).toBeUndefined()
  expect(recommend(warm).layers[0]?.garment).toBe('Long-sleeved top')
  expect(recommend({ ...warm, extraWarmth: true }).layers[0]?.garment).toBe('Thermal innerwear')
  expect(recommend(conditions(data, 'Evening', false)).layers).toHaveLength(0)
})

it('withholds stale or missing temperature suggestions and reports missing wind', () => {
  expect(recommend({ ...current, freshness: 'stale' }).layers).toHaveLength(0)
  expect(recommend({ ...current, temperatureC: undefined }).layers).toHaveLength(0)
  expect(recommend({ ...current, wind: null }).reasons.join(' ')).toContain('Wind is unknown')
})

it('distinguishes hidden layers, explicitly missing garments and confirmed alternatives', () => {
  const r = compare({ Hoodie: 'Confirmed', Gloves: 'Not wearing' }, recommend(current))
  expect(r.unknown.map(l => l.garment)).toContain('Thermal innerwear')
  expect(r.unknown.map(l => l.garment)).not.toContain('Sweater')
  expect(r.additions.map(l => l.garment)).toEqual(['Gloves'])
  expect(r.confirmed).toEqual(['Hoodie'])
})

it('requires review for low confidence and unsupported results', () => {
  expect(reviewLabel({ garment: 'Shirt', confidence: 0.2 })).toBe('Unknown')
  expect(reviewLabel({ garment: 'Unknown' })).toBe('Unknown')
  expect(reviewLabel({ garment: 'Jacket', uncertain: true })).toBe('Unknown')
})

it('rejects invalid types and oversized files before decoding', async () => {
  await expect(preview(new File([new Uint8Array(10485761)], 'large.png'))).rejects.toThrow('10 MB')
  await expect(preview(Object.assign(new File(['text'], 'fake.png', { type: 'image/png' }), {
    slice: () => ({ arrayBuffer: async () => new ArrayBuffer(0) }),
  }))).rejects.toThrow('JPEG')
})

function imageFixture() {
  const revoke = vi.fn()
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = () => 'blob:fixture'
    static revokeObjectURL = revoke
  })
  vi.stubGlobal('Image', class { naturalWidth = 20; naturalHeight = 30; decode = async () => {} })
  const file = Object.assign(new File(['test'], 'test.jpg', { type: 'image/jpeg' }), {
    slice: () => ({ arrayBuffer: async () => new Uint8Array([255, 216, 255]).buffer }),
  })
  fireEvent.change(screen.getByLabelText('Outfit file'), { target: { files: [file] } })
  return revoke
}

it('previews, corrects a fictional detection and revokes the URL on removal', async () => {
  const confirm = vi.fn()
  render(<Scanner confirm={confirm} provider={{
    async prepare() {},
    async analyze() { return { source: 'model', detections: [{ garment: 'Shirt' }] } },
  }} />)
  const revoke = imageFixture()
  fireEvent.click(await screen.findByText('Send photo for analysis'))
  fireEvent.change(await screen.findByLabelText(/Item 1/), { target: { value: 'Sweater' } })
  expect(confirm).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Confirm item 1'))
  expect(confirm).toHaveBeenCalledWith('Sweater', 'Manual correction')
  fireEvent.click(screen.getByText('Remove photo'))
  expect(screen.queryByRole('img')).toBeNull()
  expect(revoke).toHaveBeenCalledWith('blob:fixture')
})

it('keeps manual fallback on provider failure and cleans up on navigation', async () => {
  const provider = { prepare: vi.fn().mockRejectedValue(new Error()), analyze: vi.fn() }
  const view = render(<Scanner confirm={vi.fn()} provider={provider} />)
  const revoke = imageFixture()
  fireEvent.click(await screen.findByText('Send photo for analysis'))
  expect((await screen.findByRole('alert')).textContent).toMatch(/manual/)
  expect(provider.analyze).not.toHaveBeenCalled()
  view.unmount()
  expect(revoke).toHaveBeenCalled()
})

it('never calls a remote transport after declined consent', async () => {
  const send = vi.fn()
  const photo = new Blob()
  const provider = remoteForOnePhoto(send, photo, async () => false, new AbortController().signal)
  await expect(provider.analyze(photo)).rejects.toThrow()
  expect(send).not.toHaveBeenCalled()
})
