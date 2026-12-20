import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import { selectLanguage, translate } from './language'
import { istDateKey } from './planner/ist'
import AdvisoryTimeline from './components/forecast/AdvisoryTimeline'
import LanguageSelector from './layouts/LanguageSelector'
import type { Advisory } from './api/dashboard'

afterEach(() => {
  cleanup()
  selectLanguage('en-IN')
  vi.unstubAllGlobals()
})

function open(path: string) {
  vi.stubGlobal('scrollTo', vi.fn())
  render(<MemoryRouter initialEntries={[path]}><App initial={{ session: {
    name: 'Test User', email: 'fiction@example.com',
  }, profile: null }} /></MemoryRouter>)
}
const switchTo = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

it('switches a signed-in profile without discarding edits or translating names', () => {
  open('/profile')
  const input = screen.getByLabelText('Full name') as HTMLInputElement
  fireEvent.change(input, { target: { value: 'Morning' } })
  switchTo('हिन्दी')
  expect(screen.getByLabelText('पूरा नाम')).toBe(input)
  expect(input.value).toBe('Morning')
  switchTo('English')
  expect(screen.getByLabelText('Full name')).toBe(input)
})

it('keeps planner edits and the IST date boundary', () => {
  open('/heart-health')
  const input = screen.getByPlaceholderText('Optional reminder note') as HTMLInputElement
  fireEvent.change(input, { target: { value: 'Morning' } })
  switchTo('हिन्दी')
  expect(screen.getByPlaceholderText('वैकल्पिक याद')).toBe(input)
  expect(input.value).toBe('Morning')
  expect(istDateKey('2026-12-20T18:29:59Z')).toBe('2026-12-20')
  expect(istDateKey('2026-12-20T18:30:00Z')).toBe('2026-12-21')
})

it('retains original advisory content and instants alongside Hindi severity', () => {
  const advisory = { title: 'Unmapped reason · 4°C · US AQI 152 · PM2.5 65 µg/m³',
    level: 'Environmental warning', issued: '2026-12-20T00:00:00Z',
    start: '2026-12-20T01:00:00Z', end: '2026-12-20T02:00:00Z' } as Advisory
  const { container } = render(<><LanguageSelector /><AdvisoryTimeline advisory={advisory} clock={advisory.issued}/></>)
  switchTo('हिन्दी')
  expect(translate(advisory.title, 'hi-IN')).toBe(advisory.title)
  expect(screen.getByText('मूल अंग्रेज़ी — ' + advisory.title)).toBeTruthy()
  expect(screen.getByText('पर्यावरण संबंधी चेतावनी')).toBeTruthy()
  expect(Array.from(container.querySelectorAll('time'), el => el.dateTime))
    .toEqual([advisory.issued, advisory.start, advisory.end])
})
