export type RoutinePeriod = 'Morning' | 'Afternoon' | 'Evening'

export interface DailyHealthActivity {
  id: string
  title: string
  description?: string
  period: RoutinePeriod
  /** 24-hour HH:MM in IST */
  time: string
  enabled: boolean
  optional: boolean
  custom: boolean
  linkTo?: string
  linkLabel?: string
}

export interface DailyActivityCompletion {
  activityId: string
  completedAt: string
}

export interface DailyHealthPlan {
  dateIst: string
  activities: DailyHealthActivity[]
  completions: Record<string, DailyActivityCompletion>
}

export interface HealthPlannerPreferences {
  disabledIds: string[]
  timeOverrides: Record<string, string>
  customActivities: DailyHealthActivity[]
}

export interface PreventiveGuidance {
  id: string
  category: string
  title: string
  summary: string
  points: string[]
  sourceLabel: string
  sourceUrl: string
  conditionTag?: string
}

export interface BloodPressureReading {
  id: string
  systolic: number
  diastolic: number
  pulse?: number
  date: string
  time: string
  notes?: string
  demo?: boolean
}

export interface MedicationRoutine {
  id: string
  name: string
  schedule: string
  reminderTime: string
  takenToday: boolean
  notes?: string
  demo?: boolean
}

export interface HealthPlannerStorageProvider {
  loadPreferences(accountKey: string): HealthPlannerPreferences
  savePreferences(accountKey: string, prefs: HealthPlannerPreferences): void
  loadCompletions(accountKey: string, dateIst: string): Record<string, DailyActivityCompletion>
  saveCompletions(
    accountKey: string,
    dateIst: string,
    completions: Record<string, DailyActivityCompletion>,
  ): void
  clearUserState(accountKey: string): void
}

export interface PlanProgress {
  totalEnabled: number
  completedCount: number
  remainingCount: number
  percent: number
  nextUpcoming: DailyHealthActivity | null
}
