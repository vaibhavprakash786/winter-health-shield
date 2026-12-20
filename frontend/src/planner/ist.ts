import { displayLocale } from '../language'

const IST_ZONE = 'Asia/Kolkata'
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

function toDate(clock?: string | Date): Date {
  if (clock instanceof Date && Number.isFinite(clock.getTime())) return clock
  if (typeof clock === 'string') {
    const parsed = Date.parse(clock)
    if (Number.isFinite(parsed)) return new Date(parsed)
  }
  return new Date()
}

/**
 * Returns YYYY-MM-DD in Asia/Kolkata (IST) for daily rollover isolation.
 */
export function istDateKey(clock?: string | Date): string {
  const date = toDate(clock)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const year = parts.find(p => p.type === 'year')?.value ?? '1970'
  const month = parts.find(p => p.type === 'month')?.value ?? '01'
  const day = parts.find(p => p.type === 'day')?.value ?? '01'
  return `${year}-${month}-${day}`
}

/**
 * Returns a readable IST date string, e.g. "Sunday, 20 December 2026".
 */
export function formatIstDate(clock?: string | Date): string {
  const date = toDate(clock)
  return date.toLocaleDateString(displayLocale(), {
    timeZone: IST_ZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

/**
 * Returns minutes since midnight (0..1439) in Asia/Kolkata.
 */
export function currentIstMinutes(clock?: string | Date): number {
  const date = toDate(clock)
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const hour = Number(parts.find(p => p.type === 'hour')?.value ?? '0')
  const minute = Number(parts.find(p => p.type === 'minute')?.value ?? '0')
  return hour * 60 + minute
}

/**
 * Returns milliseconds remaining until the next 00:00:00 in Asia/Kolkata (UTC+05:30).
 */
export function msUntilNextIstMidnight(now: Date = new Date()): number {
  const istMs = now.getTime() + IST_OFFSET_MS
  const msIntoDay = ((istMs % DAY_MS) + DAY_MS) % DAY_MS
  const remaining = DAY_MS - msIntoDay
  return remaining > 0 ? remaining : DAY_MS
}

export function parseTimeMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  if (h == null || m == null || !Number.isFinite(h) || !Number.isFinite(m)) return 0
  return Math.max(0, Math.min(23, h)) * 60 + Math.max(0, Math.min(59, m))
}

export function formatTime12h(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(':').map(Number)
  if (hRaw == null || mRaw == null || !Number.isFinite(hRaw) || !Number.isFinite(mRaw)) return hhmm
  const period = hRaw >= 12 ? 'PM' : 'AM'
  const hour = hRaw % 12 === 0 ? 12 : hRaw % 12
  return `${hour}:${String(mRaw).padStart(2, '0')} ${period} IST`
}
