import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HeartHealthCard from './components/dashboard/HeartHealthCard'
import { AccountProvider } from './AccountProvider'
import HeartHealthPage from './pages/HeartHealthPage'
import { msUntilNextIstMidnight } from './planner/ist'
import { accountStorageKey, createLocalPlannerStorage } from './planner/storage'
import { useDailyPlanner } from './planner/useDailyPlanner'

const testAccount = {
  session: { name: 'Asha Devi', email: 'asha@example.com' },
  profile: null,
}

beforeEach(() => {
  window.localStorage.clear()
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function PlannerHarness({ email }: { email?: string | null }) {
  const planner = useDailyPlanner(email)
  return (
    <div>
      <span data-testid="date-ist">{planner.plan.dateIst}</span>
      <span data-testid="completed">{planner.progress.completedCount}</span>
      <span data-testid="total">{planner.progress.totalEnabled}</span>
      <button type="button" onClick={() => planner.toggleComplete('morning-advisory')}>
        Toggle Advisory
      </button>
      <button
        type="button"
        onClick={() =>
          planner.addCustomActivity({
            title: 'Evening tulsi tea',
            period: 'Evening',
            time: '19:00',
          })
        }
      >
        Add Custom
      </button>
    </div>
  )
}

describe('Automatic IST daily planner rollover (Stage 6F.1)', () => {
  it('computes exact ms until next IST midnight', () => {
    // 23:59:00 IST on 2026-12-20 -> 60,000 ms until 00:00:00 IST on 2026-12-21
    const oneMinBefore = new Date('2026-12-20T23:59:00+05:30')
    expect(msUntilNextIstMidnight(oneMinBefore)).toBe(60_000)
  })

  it('transitions from 11:59 PM IST to 12:00 AM IST, resets completions, preserves prior-day records and custom activities', () => {
    vi.setSystemTime(new Date('2026-12-20T23:59:00+05:30'))
    const storage = createLocalPlannerStorage()
    const key = accountStorageKey('asha@example.com')

    render(<PlannerHarness email="asha@example.com" />)
    expect(screen.getByTestId('date-ist').textContent).toBe('2026-12-20')

    // Complete an activity and add a custom activity on Dec 20
    fireEvent.click(screen.getByText('Toggle Advisory'))
    fireEvent.click(screen.getByText('Add Custom'))
    expect(screen.getByTestId('completed').textContent).toBe('1')
    expect(screen.getByTestId('total').textContent).toBe('14')

    // Advance 61 seconds past 12:00 AM IST (2026-12-21T00:00:01+05:30)
    act(() => {
      vi.advanceTimersByTime(61_000)
    })

    // Date rolled over, daily completions reset, custom activity preserved
    expect(screen.getByTestId('date-ist').textContent).toBe('2026-12-21')
    expect(screen.getByTestId('completed').textContent).toBe('0')
    expect(screen.getByTestId('total').textContent).toBe('14')

    // Previous day's stored completion record is preserved
    const dec20 = storage.loadCompletions(key, '2026-12-20')
    expect(dec20['morning-advisory']).toBeDefined()
    expect(storage.loadCompletions(key, '2026-12-21')).toEqual({})
  })

  it('updates date when browser resumes from sleep via visibilitychange or focus after midnight', () => {
    vi.setSystemTime(new Date('2026-12-20T23:30:00+05:30'))
    render(<PlannerHarness email="asha@example.com" />)

    fireEvent.click(screen.getByText('Toggle Advisory'))
    expect(screen.getByTestId('completed').textContent).toBe('1')

    // Simulate OS sleep: system clock jumps past midnight without timer firing yet
    vi.setSystemTime(new Date('2026-12-21T07:15:00+05:30'))
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })

    expect(screen.getByTestId('date-ist').textContent).toBe('2026-12-21')
    expect(screen.getByTestId('completed').textContent).toBe('0')

    // Also verify window focus triggers rollover on another day jump
    fireEvent.click(screen.getByText('Toggle Advisory'))
    expect(screen.getByTestId('completed').textContent).toBe('1')

    vi.setSystemTime(new Date('2026-12-22T06:00:00+05:30'))
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })

    expect(screen.getByTestId('date-ist').textContent).toBe('2026-12-22')
    expect(screen.getByTestId('completed').textContent).toBe('0')
  })

  it('prevents stale-date writes if an action fires after midnight before timer flush', () => {
    vi.setSystemTime(new Date('2026-12-20T23:59:30+05:30'))
    const storage = createLocalPlannerStorage()
    const key = accountStorageKey('asha@example.com')

    render(<PlannerHarness email="asha@example.com" />)
    fireEvent.click(screen.getByText('Toggle Advisory'))
    expect(storage.loadCompletions(key, '2026-12-20')['morning-advisory']).toBeDefined()

    // Jump system clock past midnight without dispatching visibilitychange/timer
    vi.setSystemTime(new Date('2026-12-21T00:05:00+05:30'))

    // User clicks Toggle Advisory — must write to 2026-12-21 and NOT overwrite 2026-12-20
    fireEvent.click(screen.getByText('Toggle Advisory'))

    expect(screen.getByTestId('date-ist').textContent).toBe('2026-12-21')
    expect(storage.loadCompletions(key, '2026-12-20')['morning-advisory']).toBeDefined()
    expect(storage.loadCompletions(key, '2026-12-21')['morning-advisory']).toBeDefined()
  })

  it('keeps Dashboard HeartHealthCard and HeartHealthPage consistent across midnight rollover', () => {
    vi.setSystemTime(new Date('2026-12-20T23:59:00+05:30'))

    render(
      <MemoryRouter>
        <AccountProvider initial={testAccount}>
          <HeartHealthCard />
          <HeartHealthPage />
        </AccountProvider>
      </MemoryRouter>,
    )

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /Mark completed: Review today's environmental advisory/i,
      }),
    )
    expect(screen.getByText(/1 of 13 activities completed/i)).toBeTruthy()

    // Advance past midnight IST
    act(() => {
      vi.advanceTimersByTime(61_000)
    })

    // Both page header date, checklist progress, and dashboard card update automatically
    expect(screen.getByText(/Monday, 21 December 2026/i)).toBeTruthy()
    expect(screen.getByText(/0 of 13 activities completed/i)).toBeTruthy()
    expect(screen.getByText(/0% routine completed/i)).toBeTruthy()
  })

  it('isolates state when switching accounts', () => {
    vi.setSystemTime(new Date('2026-12-20T10:00:00+05:30'))
    const { rerender } = render(<PlannerHarness email="asha@example.com" />)

    fireEvent.click(screen.getByText('Toggle Advisory'))
    expect(screen.getByTestId('completed').textContent).toBe('1')

    rerender(<PlannerHarness email="ravi@example.com" />)
    expect(screen.getByTestId('completed').textContent).toBe('0')

    rerender(<PlannerHarness email="asha@example.com" />)
    expect(screen.getByTestId('completed').textContent).toBe('1')
  })

  it('cleans up midnight timer and visibility/focus event listeners on unmount', () => {
    vi.setSystemTime(new Date('2026-12-20T23:50:00+05:30'))
    const clearSpy = vi.spyOn(window, 'clearTimeout')
    const docRemoveSpy = vi.spyOn(document, 'removeEventListener')
    const winRemoveSpy = vi.spyOn(window, 'removeEventListener')

    const { unmount } = render(<PlannerHarness email="asha@example.com" />)
    unmount()

    expect(clearSpy).toHaveBeenCalled()
    expect(docRemoveSpy).toHaveBeenCalledWith('visibilitychange', expect.any(Function))
    expect(winRemoveSpy).toHaveBeenCalledWith('focus', expect.any(Function))
  })
})
