import { useSyncExternalStore } from 'react'
import hindi from './hi.json'

export type Locale = 'en-IN' | 'hi-IN'
const preference = 'whs.language'
const listeners = new Set<() => void>()
function initialLocale(): Locale {
  try {
    if (localStorage.getItem(preference) === 'hi-IN') return 'hi-IN'
  } catch { /* Private browsing can disable storage. */ }
  return 'en-IN'
}
let locale = initialLocale()
document.documentElement.lang = locale
export const displayLocale = () => locale

export function selectLanguage(next: Locale) {
  document.documentElement.lang = locale = next
  try { localStorage.setItem(preference, next) } catch { /* Keep in memory. */ }
  listeners.forEach(update => update())
}

function subscribe(update: () => void) {
  listeners.add(update)
  return () => { listeners.delete(update) }
}

const messages = new Map(Object.entries(hindi))
export function translate(source: string, language: Locale) {
  if (language === 'en-IN') return source
  const translated = messages.get(source.trim())
  if (translated) return source.replace(source.trim(), () => translated)
  if (/^[\d.]+ min(\/h)?$/.test(source)) return source.replace('min', 'मिनट')
  if (/^\d+ (hours?|min)( \d+ min)?$/.test(source))
    return source.replace(/hours?/, 'घंटे').replace('min', 'मिनट')
  const date = /^(\d{1,2}) ([A-Z][a-z]{2})$/.exec(source)
  if (date) {
    const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').indexOf(date[2]!)
    if (month >= 0) return new Date(Date.UTC(2000, month, Number(date[1]))).toLocaleDateString(language,
      { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' })
  }
  const comfort = /^Using (feels-like temperature|air temperature) of (-?[\d.]+) °C for comfort\.$/.exec(source)
  if (comfort) return `आराम के लिए आधार · ${messages.get(comfort[1]!)} ${comfort[2]} °C।`
  const drop = /^Available readings within three hours drop to (-?[\d.]+) °C\. Take a removable layer\.$/.exec(source)
  if (drop) return `तीन घंटे में तापमान ${drop[1]} °C तक गिरने का अनुमान है। उतारने योग्य परत रखें।`
  return source
}

export function useLanguage() {
  const language = useSyncExternalStore(subscribe, displayLocale)
  const t = (key: keyof typeof hindi) => translate(key, language)
  function display<T>(value: T) {
    if (typeof value === 'string') return translate(value, language)
    if (typeof value === 'number' && language === 'hi-IN')
      return value.toLocaleString(language, { useGrouping: false, maximumFractionDigits: 20 })
    return value
  }
  function advisoryText(source: string) {
    const translated = translate(source, language)
    return language === 'hi-IN' && translated === source && /[a-z]/i.test(source)
      ? 'मूल अंग्रेज़ी — ' + source : translated
  }
  return { language, t, display, advisoryText }
}
