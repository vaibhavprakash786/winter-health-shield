import { useLanguage } from '../../language'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  CheckCircle2,
  Circle,
  Clock,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { PERIOD_ORDER } from '../../planner/defaults'
import { formatTime12h } from '../../planner/ist'
import type {
  DailyActivityCompletion,
  DailyHealthActivity,
  RoutinePeriod,
} from '../../planner/types'

interface DailyChecklistProps {
  activities: DailyHealthActivity[]
  completions: Record<string, DailyActivityCompletion>
  onToggleComplete: (id: string) => void
  onChangeTime: (id: string, time: string) => void
  onToggleEnabled: (id: string) => void
  onAddCustom: (input: {
    title: string
    period: RoutinePeriod
    time: string
    description?: string
  }) => unknown
  onRemoveCustom: (id: string) => void
  onResetToday: () => void
}

type FilterView = 'all' | 'upcoming' | 'completed'

export default function DailyChecklist({
  activities,
  completions,
  onToggleComplete,
  onChangeTime,
  onToggleEnabled,
  onAddCustom,
  onRemoveCustom,
  onResetToday,
}: DailyChecklistProps) {
  const { t, display } = useLanguage()
  const [view, setView] = useState<FilterView>('all')
  const [showDisabled, setShowDisabled] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  const [newTitle, setNewTitle] = useState('')
  const [newPeriod, setNewPeriod] = useState<RoutinePeriod>('Morning')
  const [newTime, setNewTime] = useState('10:00')
  const [newDesc, setNewDesc] = useState('')
  const [formError, setFormError] = useState('')

  function handleAdd(e: FormEvent) {
    e.preventDefault()
    if (!newTitle.trim()) {
      setFormError('Please enter an activity title.')
      return
    }
    onAddCustom({ title: newTitle, period: newPeriod, time: newTime, description: newDesc })
    setNewTitle('')
    setNewDesc('')
    setFormError('')
  }

  const enabledActivities = activities.filter(a => a.enabled)
  const disabledActivities = activities.filter(a => !a.enabled)

  const visibleActivities = enabledActivities.filter(a => {
    const done = Boolean(completions[a.id])
    if (view === 'upcoming') return !done
    if (view === 'completed') return done
    return true
  })

  return (
    <section className="panel space-y-6" aria-labelledby="checklist-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="checklist-heading" className="text-2xl font-bold">
            {t("Daily Preventive Checklist")}
          </h2>
          <p className="text-base text-slate-700">
            {t("Check off items at your own pace, adjust timings in IST, or add custom reminders.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(['all', 'upcoming', 'completed'] as const).map(tab => (
            <button
              key={tab}
              type="button"
              onClick={() => setView(tab)}
              aria-pressed={view === tab}
              className={`control border text-base capitalize ${
                view === tab
                  ? 'border-ocean bg-ocean text-white'
                  : 'border-blue-200 bg-white text-navy hover:bg-ice'
              }`}
            >
              {display(tab)}
            </button>
          ))}
        </div>
      </div>

      {enabledActivities.length === 0 && (
        <div className="rounded-xl border border-blue-200 bg-ice p-5" role="status">
          <p className="font-semibold">{t("Your active daily routine is currently empty.")}</p>
          <p className="mt-1 text-base">
            {t("Add a custom activity below or re-enable optional activities to build your plan.")}
          </p>
        </div>
      )}

      {PERIOD_ORDER.map(period => {
        const items = visibleActivities.filter(a => a.period === period)
        if (!items.length) return null
        return (
          <div key={period} className="space-y-3">
            <h3 className="border-b border-blue-100 pb-2 text-xl font-bold text-ocean">
              {display(period)} {t("routine")}
            </h3>
            <ul className="space-y-3">
              {items.map(item => {
                const done = Boolean(completions[item.id])
                return (
                  <li
                    key={item.id}
                    className={`rounded-2xl border p-4 transition-colors ${
                      done
                        ? 'border-teal-200 bg-teal-50/70'
                        : 'border-blue-100 bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={done}
                          aria-label={display(`${display(done ? 'Undo' : 'Mark completed')}: ${item.custom ? item.title : display(item.title)}`)}
                          onClick={() => onToggleComplete(item.id)}
                          className={`mt-0.5 inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl border-2 ${
                            done
                              ? 'border-pine bg-pine text-white'
                              : 'border-ocean bg-white text-ocean hover:bg-ice'
                          }`}
                        >
                          {done ? <CheckCircle2 size={24} aria-hidden /> : <Circle size={24} aria-hidden />}
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`text-lg font-bold ${done ? 'line-through text-slate-600' : 'text-navy'}`}>
                              {item.custom ? item.title : display(item.title)}
                            </span>
                            {done && (
                              <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-sm font-bold text-pine">
                                {t("Completed")}
                              </span>
                            )}
                            {item.custom && (
                              <span className="rounded-full bg-ice px-2.5 py-0.5 text-sm font-bold text-ocean">
                                {t("Custom")}
                              </span>
                            )}
                          </div>
                          {item.description && (
                            <p className="mt-1 text-base text-slate-700">{item.custom ? item.description : display(item.description)}</p>
                          )}
                          <div className="mt-2 flex flex-wrap items-center gap-3 text-base">
                            <label className="inline-flex items-center gap-2 font-semibold text-navy">
                              <Clock size={18} className="text-pine" aria-hidden />
                              <span className="sr-only">{t("Time for")} {item.custom ? item.title : display(item.title)}</span>
                              <input
                                type="time"
                                aria-label={display(`${t('Time for')} ${item.custom ? item.title : display(item.title)}`)}
                                value={item.time}
                                onChange={e => onChangeTime(item.id, e.target.value)}
                                className="rounded-lg border border-slate-400 bg-white px-2.5 py-1.5 text-base font-semibold text-navy"
                              />
                              <span className="text-sm text-slate-600">({display(formatTime12h(item.time))})</span>
                            </label>
                            {item.linkTo && item.linkLabel && (
                              <Link className="font-bold text-ocean underline" to={item.linkTo}>
                                {display(item.linkLabel)}
                              </Link>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {item.optional && (
                          <button
                            type="button"
                            onClick={() => onToggleEnabled(item.id)}
                            className="control border border-slate-300 bg-white text-base text-navy hover:bg-ice"
                            aria-label={display(`${t('Disable')} ${item.custom ? item.title : display(item.title)}`)}
                          >
                            <EyeOff size={18} aria-hidden />
                            {t("Hide")}
                          </button>
                        )}
                        {item.custom && (
                          <button
                            type="button"
                            onClick={() => onRemoveCustom(item.id)}
                            className="control border border-red-200 bg-white text-base text-emergency hover:bg-red-50"
                            aria-label={display(`${t('Remove')} ${item.custom ? item.title : display(item.title)}`)}
                          >
                            <Trash2 size={18} aria-hidden />
                            {t("Remove")}
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}

      {enabledActivities.length > 0 && visibleActivities.length === 0 && (
        <p className="rounded-xl bg-ice p-4 text-base font-medium">
          {t("No activities match the \"")}{display(view)}{t("\" filter right now.")}
        </p>
      )}

      {/* Disabled optional activities */}
      {disabledActivities.length > 0 && (
        <div className="border-t border-blue-100 pt-4">
          <button
            type="button"
            onClick={() => setShowDisabled(v => !v)}
            className="control border border-blue-200 bg-ice text-ocean"
            aria-expanded={showDisabled}
          >
            <Eye size={18} aria-hidden />
            {display(showDisabled ? 'Hide' : 'Show')} {t("hidden optional activities (")}{display(disabledActivities.length)})
          </button>
          {showDisabled && (
            <ul className="mt-3 space-y-2">
              {disabledActivities.map(item => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-slate-50 p-3"
                >
                  <span className="font-semibold text-slate-700">
                    {display(item.period)} · {item.custom ? item.title : display(item.title)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleEnabled(item.id)}
                    className="control bg-white text-ocean underline"
                  >
                    {t("Enable activity")}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Add custom activity */}
      <form
        onSubmit={handleAdd}
        className="space-y-4 rounded-2xl border border-blue-100 bg-ice p-4 sm:p-5"
        aria-labelledby="add-custom-heading"
      >
        <h3 id="add-custom-heading" className="flex items-center gap-2 text-xl font-bold">
          <Plus size={22} className="text-pine" aria-hidden />
          {t("Add a custom routine activity")}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block sm:col-span-2">
            <span className="font-semibold">{t("Activity name")}</span>
            <input
              type="text"
              className="entry mt-1"
              placeholder={t("e.g. Warm herbal tea or gentle stretching")}
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="font-semibold">{t("Time of day")}</span>
            <select
              className="entry mt-1"
              value={newPeriod}
              onChange={e => setNewPeriod(e.target.value as RoutinePeriod)}
            >
              {PERIOD_ORDER.map(p => (
                <option key={p} value={p}>
                  {display(p)}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="font-semibold">{t("Time (IST)")}</span>
            <input
              type="time"
              className="entry mt-1"
              value={newTime}
              onChange={e => setNewTime(e.target.value)}
            />
          </label>
        </div>
        <label className="block">
          <span className="font-semibold">{t("Optional note")}</span>
          <input
            type="text"
            className="entry mt-1"
            placeholder={t("Optional reminder note")}
            value={newDesc}
            onChange={e => setNewDesc(e.target.value)}
          />
        </label>
        {formError && (
          <p className="error" role="alert">
            {display(formError)}
          </p>
        )}
        <button type="submit" className="primary">
          <Plus size={20} aria-hidden />
          {t("Add to today's plan")}
        </button>
      </form>

      {/* Reset today's completions with confirmation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-blue-100 pt-4">
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="control border border-slate-300 bg-white text-navy hover:bg-ice"
          >
            <RotateCcw size={18} aria-hidden />
            {t("Reset today's checkmarks")}
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-orange-300 bg-orange-50 p-3">
            <span className="font-semibold text-warning">
              {t("Clear all completed checkmarks for today?")}
            </span>
            <button
              type="button"
              onClick={() => {
                onResetToday()
                setConfirmReset(false)
              }}
              className="control bg-warning text-white"
            >
              {t("Confirm reset")}
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="control border border-slate-400 bg-white text-navy"
            >
              {t("Cancel")}
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
