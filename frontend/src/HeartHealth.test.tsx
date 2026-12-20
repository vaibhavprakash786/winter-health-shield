import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import { dashboardService } from './api/dashboard'
import type { HealthProfile } from './api/profile'
import { validateBpInput } from './components/planner/BloodPressureJournal'
import { buildDailyPlan, calculateProgress, DEFAULT_ACTIVITIES } from './planner/defaults'
import { selectPreventiveGuidance } from './planner/education'
import { istDateKey } from './planner/ist'
import { accountStorageKey, createLocalPlannerStorage } from './planner/storage'

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const testProfile: HealthProfile = {
  name: 'Asha Devi',
  age: 68,
  city: 'Patna',
  conditions: ['High blood pressure', 'Diabetes'],
  activity: 'Morning',
  notifications: { enabled: false },
}

describe('Daily Heart Health Planner core logic', () => {
  it('generates default plan and calculates progress including 5/8 = 62.5%', () => {
    const eightIds = DEFAULT_ACTIVITIES.slice(0, 8)
    const disabledIds = DEFAULT_ACTIVITIES.slice(8).map(a => a.id)
    const plan = buildDailyPlan(
      { disabledIds, timeOverrides: {}, customActivities: [] },
      {
        [eightIds[0]!.id]: { activityId: eightIds[0]!.id, completedAt: '2026-12-20T07:05:00Z' },
        [eightIds[1]!.id]: { activityId: eightIds[1]!.id, completedAt: '2026-12-20T07:35:00Z' },
        [eightIds[2]!.id]: { activityId: eightIds[2]!.id, completedAt: '2026-12-20T08:05:00Z' },
        [eightIds[3]!.id]: { activityId: eightIds[3]!.id, completedAt: '2026-12-20T08:35:00Z' },
        [eightIds[4]!.id]: { activityId: eightIds[4]!.id, completedAt: '2026-12-20T09:05:00Z' },
      },
      '2026-12-20',
    )
    const progress = calculateProgress(plan.activities, plan.completions)
    expect(progress.totalEnabled).toBe(8)
    expect(progress.completedCount).toBe(5)
    expect(progress.remainingCount).toBe(3)
    expect(progress.percent).toBe(62.5)
    expect(progress.nextUpcoming?.id).toBe(eightIds[5]!.id)
  })

  it('handles empty routine gracefully when all activities are disabled', () => {
    const disabledIds = DEFAULT_ACTIVITIES.map(a => a.id)
    const plan = buildDailyPlan(
      { disabledIds, timeOverrides: {}, customActivities: [] },
      {},
      '2026-12-20',
    )
    const progress = calculateProgress(plan.activities, plan.completions)
    expect(progress.totalEnabled).toBe(0)
    expect(progress.completedCount).toBe(0)
    expect(progress.remainingCount).toBe(0)
    expect(progress.percent).toBe(0)
    expect(progress.nextUpcoming).toBeNull()
  })

  it('enforces daily rollover in Asia/Kolkata timezone and isolates accounts', () => {
    expect(istDateKey('2026-12-20T18:29:00Z')).toBe('2026-12-20') // 23:59 IST
    expect(istDateKey('2026-12-20T18:35:00Z')).toBe('2026-12-21') // 00:05 IST next day

    const storage = createLocalPlannerStorage()
    const keyA = accountStorageKey('asha@example.com')
    const keyB = accountStorageKey('ravi@example.com')
    expect(keyA).not.toBe(keyB)
    expect(keyA).not.toContain('asha@example.com')

    storage.saveCompletions(keyA, '2026-12-20', {
      'morning-advisory': { activityId: 'morning-advisory', completedAt: '2026-12-20T07:00:00Z' },
    })
    // Next day rollover has no completions carried over
    expect(storage.loadCompletions(keyA, '2026-12-21')).toEqual({})
    // Other account is isolated
    expect(storage.loadCompletions(keyB, '2026-12-20')).toEqual({})
  })

  it('selects generic education when profile is missing and personalized cards when present', () => {
    const generic = selectPreventiveGuidance(null)
    expect(generic.some(c => c.id === 'general-cold-awareness')).toBe(true)
    expect(generic.some(c => c.id === 'hypertension-guidance')).toBe(false)

    const personalized = selectPreventiveGuidance(testProfile)
    expect(personalized.some(c => c.id === 'older-adults-cold')).toBe(true)
    expect(personalized.some(c => c.id === 'hypertension-guidance')).toBe(true)
    expect(personalized.some(c => c.id === 'diabetes-guidance')).toBe(true)
  })

  it('validates blood pressure inputs without clinical diagnosis', () => {
    expect(
      validateBpInput({ systolic: '120', diastolic: '80', pulse: '72', date: '2026-12-20', time: '08:00' }).reading,
    ).toEqual({ systolic: 120, diastolic: 80, pulse: 72, date: '2026-12-20', time: '08:00' })
    expect(
      validateBpInput({ systolic: '80', diastolic: '120', pulse: '', date: '2026-12-20', time: '08:00' }).error,
    ).toMatch(/lower than systolic/)
    expect(
      validateBpInput({ systolic: '350', diastolic: '80', pulse: '', date: '2026-12-20', time: '08:00' }).error,
    ).toMatch(/systolic/)
    expect(
      validateBpInput({ systolic: '120', diastolic: '80', pulse: '300', date: '2026-12-20', time: '08:00' }).error,
    ).toMatch(/pulse/)
  })
})

describe('Daily Heart Health Planner UI and integrations', () => {
  it('supports signed-out visitor with checklist, nutrition, education, and emergency 112', () => {
    render(
      <MemoryRouter initialEntries={['/heart-health']}>
        <App initial={{ session: null, profile: null }} />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'My Daily Heart Health Plan' })).toBeTruthy()
    expect(screen.getByText(/Sign in for live local advisories/i)).toBeTruthy()
    expect(screen.getAllByRole('link', { name: /112/i }).length).toBeGreaterThan(0)
    expect(screen.getByText(/Heart-Healthy Indian Nutrition Guide/i)).toBeTruthy()
    expect(screen.getByText(/Voluntary Smoke-Free Support/i)).toBeTruthy()
  })

  it('completes and undoes activities, adds custom activity, edits timing, and never stores BP/meds in localStorage', async () => {
    const mockData = await dashboardService.load('combined', 'Morning')
    mockData.meta.simulated = false
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(mockData), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    )

    render(
      <MemoryRouter initialEntries={['/heart-health']}>
        <App initial={{ session: { name: 'Asha Devi', email: 'asha@example.com' }, profile: testProfile }} />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText(/Today's Environmental Summary/i)).toBeTruthy()
    })

    // Integrated tools rendered
    expect(screen.getAllByRole('link', { name: /Open Sunlight Planner/i }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: /Compare walk times/i }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: /Open Smart Winter Wardrobe/i }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: /Scan Outfit/i }).length).toBeGreaterThan(0)

    // Complete an activity and verify progress updates
    const firstCheckbox = screen.getByRole('checkbox', {
      name: /Mark completed: Review today's environmental advisory/i,
    })
    fireEvent.click(firstCheckbox)
    expect(screen.getByText(/1 of 13 activities completed/i)).toBeTruthy()

    // Undo completion
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /Undo: Review today's environmental advisory/i,
      }),
    )
    expect(screen.getByText(/0 of 13 activities completed/i)).toBeTruthy()

    // Edit timing
    const timeInput = screen.getByLabelText(/Time for Review today's environmental advisory/i) as HTMLInputElement
    fireEvent.change(timeInput, { target: { value: '06:45' } })
    expect(timeInput.value).toBe('06:45')

    // Add custom activity
    fireEvent.change(screen.getByLabelText(/Activity name/i), {
      target: { value: 'Warm ginger tulsi tea' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Add to today's plan/i }))
    expect(screen.getByText('Warm ginger tulsi tea')).toBeTruthy()
    expect(screen.getByText(/0 of 14 activities completed/i)).toBeTruthy()

    // Log session BP reading and medication routine — verify neither is written to localStorage
    fireEvent.change(screen.getByLabelText(/Systolic \(mmHg\)/i), { target: { value: '124' } })
    fireEvent.change(screen.getByLabelText(/Diastolic \(mmHg\)/i), { target: { value: '78' } })
    fireEvent.click(screen.getByRole('button', { name: /Log session reading/i }))
    expect(screen.getByText(/124\/78 mmHg/)).toBeTruthy()

    fireEvent.change(screen.getByLabelText(/Medication name/i), { target: { value: 'Morning Rx' } })
    fireEvent.click(screen.getByRole('button', { name: /Add to session routine/i }))
    expect(screen.getByText('Morning Rx')).toBeTruthy()

    const dumpedStorage = Object.keys(window.localStorage)
      .map(k => window.localStorage.getItem(k) ?? '')
      .join(' ')
    expect(dumpedStorage).not.toContain('124')
    expect(dumpedStorage).not.toContain('Morning Rx')
    expect(dumpedStorage).not.toContain('asha@example.com')
  })

  it('shows Today’s Heart Health Plan card on Dashboard and links to /heart-health', async () => {
    const mockData = await dashboardService.load('combined', 'Morning')
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(mockData), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    )

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <App initial={{ session: { name: 'Asha Devi', email: 'asha@example.com' }, profile: testProfile }} />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: /Today's Heart Health Plan/i })).toBeTruthy()
    const link = screen.getByRole('link', { name: /View Daily Plan/i })
    expect(link.getAttribute('href')).toBe('/heart-health')
  })

  it('handles stale environmental data honestly while keeping checklist and emergency access', async () => {
    const staleData = await dashboardService.load('stale', 'Morning')
    staleData.meta.simulated = false
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(staleData), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    )

    render(
      <MemoryRouter initialEntries={['/heart-health']}>
        <App initial={{ session: { name: 'Asha Devi', email: 'asha@example.com' }, profile: testProfile }} />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText(/Outdated observations/i)).toBeTruthy()
    })
    expect(screen.getByRole('heading', { name: 'Daily Preventive Checklist' })).toBeTruthy()
    expect(screen.getAllByRole('link', { name: /112/i }).length).toBeGreaterThan(0)
  })

  it('clears temporary session state when user signs out', async () => {
    const mockData = await dashboardService.load('combined', 'Morning')
    vi.spyOn(globalThis, 'fetch').mockImplementation(async url => {
      if (String(url).includes('/api/logout')) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 })
      }
      return new Response(JSON.stringify(mockData), { status: 200 })
    })

    render(
      <MemoryRouter initialEntries={['/heart-health']}>
        <App initial={{ session: { name: 'Asha Devi', email: 'asha@example.com' }, profile: testProfile }} />
      </MemoryRouter>,
    )

    fireEvent.change(screen.getByLabelText(/Medication name/i), { target: { value: 'SecretMed' } })
    fireEvent.click(screen.getByRole('button', { name: /Add to session routine/i }))
    expect(screen.getByText('SecretMed')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /Log out/i }))
    await waitFor(() => {
      expect(screen.queryByText('SecretMed')).toBeNull()
    })
  })
})
