import type {
  DailyActivityCompletion,
  HealthPlannerPreferences,
  HealthPlannerStorageProvider,
} from './types'

const PREFIX = 'whs.planner.v1'

const EMPTY_PREFS: HealthPlannerPreferences = {
  disabledIds: [],
  timeOverrides: {},
  customActivities: [],
}

export function accountStorageKey(email?: string | null): string {
  const normalized = email?.trim().toLowerCase()
  if (!normalized) return 'guest'
  // Simple deterministic non-reversible hash so raw email is not used in storage keys
  let hash = 2166136261
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return 'acct-' + (hash >>> 0).toString(36)
}

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const probeKey = `${PREFIX}.__probe__`
    window.localStorage.setItem(probeKey, '1')
    window.localStorage.removeItem(probeKey)
    return window.localStorage
  } catch {
    return null
  }
}

export function createLocalPlannerStorage(): HealthPlannerStorageProvider {
  const memPrefs = new Map<string, HealthPlannerPreferences>()
  const memCompletions = new Map<string, Record<string, DailyActivityCompletion>>()

  return {
    loadPreferences(accountKey) {
      const storage = getStorage()
      const key = `${PREFIX}.${accountKey}.prefs`
      if (!storage) return memPrefs.get(key) ?? { ...EMPTY_PREFS, disabledIds: [], timeOverrides: {}, customActivities: [] }
      try {
        const raw = storage.getItem(key)
        if (!raw) return { ...EMPTY_PREFS, disabledIds: [], timeOverrides: {}, customActivities: [] }
        const parsed = JSON.parse(raw) as Partial<HealthPlannerPreferences>
        return {
          disabledIds: Array.isArray(parsed.disabledIds) ? parsed.disabledIds.filter(x => typeof x === 'string') : [],
          timeOverrides: parsed.timeOverrides && typeof parsed.timeOverrides === 'object' ? parsed.timeOverrides : {},
          customActivities: Array.isArray(parsed.customActivities) ? parsed.customActivities : [],
        }
      } catch {
        return { ...EMPTY_PREFS, disabledIds: [], timeOverrides: {}, customActivities: [] }
      }
    },
    savePreferences(accountKey, prefs) {
      const key = `${PREFIX}.${accountKey}.prefs`
      memPrefs.set(key, prefs)
      const storage = getStorage()
      if (!storage) return
      try {
        storage.setItem(key, JSON.stringify(prefs))
      } catch {
        // Fallback already stored in memory
      }
    },
    loadCompletions(accountKey, dateIst) {
      const key = `${PREFIX}.${accountKey}.completions.${dateIst}`
      const storage = getStorage()
      if (!storage) return memCompletions.get(key) ?? {}
      try {
        const raw = storage.getItem(key)
        if (!raw) return {}
        const parsed = JSON.parse(raw)
        return parsed && typeof parsed === 'object' ? (parsed as Record<string, DailyActivityCompletion>) : {}
      } catch {
        return {}
      }
    },
    saveCompletions(accountKey, dateIst, completions) {
      const key = `${PREFIX}.${accountKey}.completions.${dateIst}`
      memCompletions.set(key, completions)
      const storage = getStorage()
      if (!storage) return
      try {
        // Remove previous dates for this account to keep storage tidy and prevent stale day carry-over
        const accountPrefix = `${PREFIX}.${accountKey}.completions.`
        for (let i = storage.length - 1; i >= 0; i--) {
          const k = storage.key(i)
          if (k && k.startsWith(accountPrefix) && k !== key) {
            storage.removeItem(k)
          }
        }
        storage.setItem(key, JSON.stringify(completions))
      } catch {
        // Fallback already stored in memory
      }
    },
    clearUserState(accountKey) {
      for (const k of [...memPrefs.keys()]) {
        if (k.startsWith(`${PREFIX}.${accountKey}.`)) memPrefs.delete(k)
      }
      for (const k of [...memCompletions.keys()]) {
        if (k.startsWith(`${PREFIX}.${accountKey}.`)) memCompletions.delete(k)
      }
    },
  }
}

export const defaultPlannerStorage = createLocalPlannerStorage()
