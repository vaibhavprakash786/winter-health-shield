import { parseTimeMinutes } from './ist'
import type {
  DailyActivityCompletion,
  DailyHealthActivity,
  DailyHealthPlan,
  HealthPlannerPreferences,
  PlanProgress,
  RoutinePeriod,
} from './types'

export const PERIOD_ORDER: RoutinePeriod[] = ['Morning', 'Afternoon', 'Evening']

export const DEFAULT_ACTIVITIES: DailyHealthActivity[] = [
  {
    id: 'morning-advisory',
    title: "Review today's environmental advisory",
    description: 'Check temperature, feels-like, and US AQI before planning outdoor tasks.',
    period: 'Morning',
    time: '07:00',
    enabled: true,
    optional: false,
    custom: false,
    linkTo: '/forecast',
    linkLabel: 'Open forecast & advisories',
  },
  {
    id: 'morning-bp-review',
    title: 'Review existing clinician-directed blood pressure routine',
    description: 'Optional check-in for users who already track blood pressure as advised by their doctor.',
    period: 'Morning',
    time: '07:30',
    enabled: true,
    optional: true,
    custom: false,
  },
  {
    id: 'morning-meds-review',
    title: 'Review existing medication schedule',
    description: 'Optional reminder to check your clinician-prescribed schedule. Never alter dosages on your own.',
    period: 'Morning',
    time: '08:00',
    enabled: true,
    optional: true,
    custom: false,
  },
  {
    id: 'morning-breakfast',
    title: 'Review heart-healthy breakfast suggestions',
    description: 'Choose warm, lower-salt, whole-grain Indian breakfast options suited to your diet.',
    period: 'Morning',
    time: '08:30',
    enabled: true,
    optional: true,
    custom: false,
  },
  {
    id: 'morning-wardrobe',
    title: "Prepare today's winter outfit",
    description: 'Check recommended layers for current or forecast temperatures before stepping out.',
    period: 'Morning',
    time: '09:00',
    enabled: true,
    optional: false,
    custom: false,
    linkTo: '/wardrobe',
    linkLabel: 'Open Smart Winter Wardrobe',
  },
  {
    id: 'afternoon-sunlight',
    title: 'Review available sunlight opportunities',
    description: 'Check whether a clear, low-pollution daylight window is available today.',
    period: 'Afternoon',
    time: '12:30',
    enabled: true,
    optional: true,
    custom: false,
    linkTo: '/sunlight',
    linkLabel: 'Open Sunlight Planner',
  },
  {
    id: 'afternoon-lunch',
    title: 'Review heart-healthy lunch suggestions',
    description: 'Include seasonal vegetables, pulses, and whole grains with mindful salt and oil.',
    period: 'Afternoon',
    time: '13:00',
    enabled: true,
    optional: true,
    custom: false,
  },
  {
    id: 'afternoon-walk',
    title: 'Review walking conditions',
    description: 'Compare walk timings against cold and PM2.5 windows, or choose indoor movement if advised.',
    period: 'Afternoon',
    time: '15:30',
    enabled: true,
    optional: true,
    custom: false,
    linkTo: '/forecast',
    linkLabel: 'Compare walk times',
  },
  {
    id: 'afternoon-outfit',
    title: 'Prepare suitable clothing before outdoor activity',
    description: 'Dress in removable warm layers and cover head, neck, and hands in chilly wind.',
    period: 'Afternoon',
    time: '16:00',
    enabled: true,
    optional: true,
    custom: false,
    linkTo: '/wardrobe',
    linkLabel: 'Check afternoon layers',
  },
  {
    id: 'evening-advisory',
    title: 'Review evening temperature and environmental advisories',
    description: 'Check if evening temperatures drop or air quality worsens after sunset.',
    period: 'Evening',
    time: '18:00',
    enabled: true,
    optional: false,
    custom: false,
    linkTo: '/forecast',
    linkLabel: 'Check evening conditions',
  },
  {
    id: 'evening-forecast',
    title: "Review tomorrow's forecast",
    description: 'Look ahead for cold-spell notices or morning pollution windows tomorrow.',
    period: 'Evening',
    time: '19:30',
    enabled: true,
    optional: true,
    custom: false,
    linkTo: '/forecast',
    linkLabel: 'View 5-day forecast',
  },
  {
    id: 'evening-review',
    title: 'Review completed activities',
    description: 'Reflect on today’s routine without pressure—skipped items are never penalized.',
    period: 'Evening',
    time: '20:30',
    enabled: true,
    optional: true,
    custom: false,
  },
  {
    id: 'evening-prep',
    title: 'Prepare for the next day',
    description: 'Keep warm layers, scarf, and clinician-directed essentials ready for morning.',
    period: 'Evening',
    time: '21:00',
    enabled: true,
    optional: true,
    custom: false,
  },
]

export function sortActivities(activities: DailyHealthActivity[]): DailyHealthActivity[] {
  return [...activities].sort((a, b) => {
    const pDiff = PERIOD_ORDER.indexOf(a.period) - PERIOD_ORDER.indexOf(b.period)
    if (pDiff !== 0) return pDiff
    return parseTimeMinutes(a.time) - parseTimeMinutes(b.time)
  })
}

export function buildDailyPlan(
  prefs: HealthPlannerPreferences,
  completions: Record<string, DailyActivityCompletion>,
  dateIst: string,
): DailyHealthPlan {
  const disabled = new Set(prefs.disabledIds)
  const base = DEFAULT_ACTIVITIES.map(item => ({
    ...item,
    time: prefs.timeOverrides[item.id] ?? item.time,
    enabled: item.optional ? !disabled.has(item.id) : !disabled.has(item.id),
  }))
  const custom = prefs.customActivities.map(item => ({
    ...item,
    time: prefs.timeOverrides[item.id] ?? item.time,
    enabled: !disabled.has(item.id),
    custom: true,
  }))
  return {
    dateIst,
    activities: sortActivities([...base, ...custom]),
    completions,
  }
}

export function calculateProgress(
  activities: DailyHealthActivity[],
  completions: Record<string, DailyActivityCompletion>,
): PlanProgress {
  const enabled = sortActivities(activities.filter(a => a.enabled))
  const totalEnabled = enabled.length
  if (totalEnabled === 0) {
    return {
      totalEnabled: 0,
      completedCount: 0,
      remainingCount: 0,
      percent: 0,
      nextUpcoming: null,
    }
  }
  const completedCount = enabled.filter(a => Boolean(completions[a.id])).length
  const remainingCount = totalEnabled - completedCount
  const percent = Math.round((completedCount / totalEnabled) * 1000) / 10
  const nextUpcoming = enabled.find(a => !completions[a.id]) ?? null
  return {
    totalEnabled,
    completedCount,
    remainingCount,
    percent,
    nextUpcoming,
  }
}
