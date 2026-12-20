import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from './App'

vi.mock('./api/transport', async importOriginal => ({
  ...await importOriginal<typeof import('./api/transport')>(), cloud: true,
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function visit(path: string) {
  vi.stubGlobal('scrollTo', vi.fn())
  render(<MemoryRouter initialEntries={[path]}><App initial={{ session: null, profile: null }} /></MemoryRouter>)
}

it.each(['/profile', '/dashboard', '/heart-health', '/forecast', '/sunlight', '/wardrobe', '/family'])(
  'requires login for %s in cloud builds', path => {
    visit(path)
    expect(screen.getByRole('heading', { name: 'Log in' })).toBeTruthy()
  })

it.each(['/', '/welcome', '/education', '/privacy', '/emergency', '/register'])(
  'keeps %s public', path => {
    visit(path)
    expect(screen.queryByRole('heading', { name: 'Log in' })).toBeNull()
    expect(document.querySelector('a[href="tel:112"]')).toBeTruthy()
    expect(screen.queryByText('Page not found')).toBeNull()
  })
