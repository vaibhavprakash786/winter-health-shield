import { useCallback, useEffect, useMemo, useState } from 'react'
import { buildDailyPlan, calculateProgress } from './defaults'
import { istDateKey, msUntilNextIstMidnight } from './ist'
import { accountStorageKey, defaultPlannerStorage } from './storage'
import type {
  DailyActivityCompletion,
  DailyHealthActivity,
  HealthPlannerPreferences,
  HealthPlannerStorageProvider,
  RoutinePeriod,
} from './types'

export function useDailyPlanner(
  accountEmail?: string | null,
  clock?: string,
  storage: HealthPlannerStorageProvider = defaultPlannerStorage,
) {
  const accountKey = useMemo(() => accountStorageKey(accountEmail), [accountEmail])
  const [dateIst, setDateIst] = useState<string>(() => istDateKey(clock))

  const [prefs, setPrefs] = useState<HealthPlannerPreferences>(() =>
    storage.loadPreferences(accountKey),
  )
  const [completions, setCompletions] = useState<Record<string, DailyActivityCompletion>>(() =>
    storage.loadCompletions(accountKey, dateIst),
  )

  // Keep IST date synchronized across midnight rollover, browser sleep, tab visibility, and window focus.
  useEffect(() => {
    if (clock) {
      setDateIst(istDateKey(clock))
      return
    }

    let timerId: number | undefined
    let active = true

    const syncDate = () => {
      if (!active) return
      const current = istDateKey()
      setDateIst(prev => (prev === current ? prev : current))
    }

    const scheduleNextMidnight = () => {
      if (!active) return
      const delay = msUntilNextIstMidnight() + 50
      timerId = window.setTimeout(() => {
        syncDate()
        scheduleNextMidnight()
      }, delay)
    }

    syncDate()
    scheduleNextMidnight()

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncDate()
      }
    }

    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('focus', syncDate)

    return () => {
      active = false
      if (timerId !== undefined) window.clearTimeout(timerId)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('focus', syncDate)
    }
  }, [clock])

  useEffect(() => {
    setPrefs(storage.loadPreferences(accountKey))
    setCompletions(storage.loadCompletions(accountKey, dateIst))
  }, [accountKey, dateIst, storage])

  const updatePrefs = useCallback(
    (updater: (prev: HealthPlannerPreferences) => HealthPlannerPreferences) => {
      setPrefs(prev => {
        const next = updater(prev)
        storage.savePreferences(accountKey, next)
        return next
      })
    },
    [accountKey, storage],
  )

  const updateCompletions = useCallback(
    (
      updater: (
        prev: Record<string, DailyActivityCompletion>,
      ) => Record<string, DailyActivityCompletion>,
    ) => {
      const liveDateIst = clock ? istDateKey(clock) : istDateKey()
      if (liveDateIst !== dateIst) {
        // Prevent stale-date writes if midnight passed before React flushed state.
        setDateIst(liveDateIst)
        const freshBase = storage.loadCompletions(accountKey, liveDateIst)
        const next = updater(freshBase)
        storage.saveCompletions(accountKey, liveDateIst, next)
        setCompletions(next)
        return
      }
      setCompletions(prev => {
        const next = updater(prev)
        storage.saveCompletions(accountKey, dateIst, next)
        return next
      })
    },
    [accountKey, clock, dateIst, storage],
  )

  const plan = useMemo(
    () => buildDailyPlan(prefs, completions, dateIst),
    [prefs, completions, dateIst],
  )

  const progress = useMemo(
    () => calculateProgress(plan.activities, plan.completions),
    [plan.activities, plan.completions],
  )

  const toggleComplete = useCallback(
    (activityId: string) => {
      updateCompletions(prev => {
        if (prev[activityId]) {
          const next = { ...prev }
          delete next[activityId]
          return next
        }
        return {
          ...prev,
          [activityId]: { activityId, completedAt: new Date().toISOString() },
        }
      })
    },
    [updateCompletions],
  )

  const setActivityTime = useCallback(
    (activityId: string, time: string) => {
      if (!/^\d{2}:\d{2}$/.test(time)) return
      updatePrefs(prev => ({
        ...prev,
        timeOverrides: { ...prev.timeOverrides, [activityId]: time },
      }))
    },
    [updatePrefs],
  )

  const toggleActivityEnabled = useCallback(
    (activityId: string) => {
      updatePrefs(prev => {
        const disabled = new Set(prev.disabledIds)
        if (disabled.has(activityId)) disabled.delete(activityId)
        else disabled.add(activityId)
        return { ...prev, disabledIds: [...disabled] }
      })
    },
    [updatePrefs],
  )

  const addCustomActivity = useCallback(
    (input: { title: string; period: RoutinePeriod; time: string; description?: string }) => {
      const title = input.title.trim()
      if (!title) return null
      const id = 'custom-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6)
      const activity: DailyHealthActivity = {
        id,
        title,
        description: input.description?.trim() || undefined,
        period: input.period,
        time: /^\d{2}:\d{2}$/.test(input.time) ? input.time : '10:00',
        enabled: true,
        optional: true,
        custom: true,
      }
      updatePrefs(prev => ({
        ...prev,
        customActivities: [...prev.customActivities, activity],
      }))
      return activity
    },
    [updatePrefs],
  )

  const removeCustomActivity = useCallback(
    (activityId: string) => {
      updatePrefs(prev => {
        const nextOverrides = { ...prev.timeOverrides }
        delete nextOverrides[activityId]
        return {
          ...prev,
          disabledIds: prev.disabledIds.filter(id => id !== activityId),
          timeOverrides: nextOverrides,
          customActivities: prev.customActivities.filter(a => a.id !== activityId),
        }
      })
      updateCompletions(prev => {
        if (!prev[activityId]) return prev
        const next = { ...prev }
        delete next[activityId]
        return next
      })
    },
    [updatePrefs, updateCompletions],
  )

  const resetToday = useCallback(() => {
    updateCompletions(() => ({}))
  }, [updateCompletions])

  return {
    accountKey,
    prefs,
    done: completions,
    restore(saved: HealthPlannerPreferences, done: Record<string, DailyActivityCompletion>) {
      storage.savePreferences(accountKey, saved)
      storage.saveCompletions(accountKey, dateIst, done)
      setPrefs(saved)
      setCompletions(done)
    },
    dateIst,
    plan,
    progress,
    toggleComplete,
    setActivityTime,
    toggleActivityEnabled,
    addCustomActivity,
    removeCustomActivity,
    resetToday,
  }
}
