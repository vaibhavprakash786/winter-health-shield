import { useLanguage } from '../../language'
import { useState, type FormEvent } from 'react'
import { CheckCircle2, Circle, Pill, Plus, Trash2 } from 'lucide-react'
import { formatTime12h } from '../../planner/ist'
import type { MedicationRoutine } from '../../planner/types'

export default function MedicationRoutinePanel({ items, setItems }: {
  items: MedicationRoutine[]
  setItems: (update: (prev: MedicationRoutine[]) => MedicationRoutine[]) => void
}) {
  const { t, display } = useLanguage()
  const [name, setName] = useState('')
  const [schedule, setSchedule] = useState<string>()
  const [reminderTime, setReminderTime] = useState('08:00')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  function handleAdd(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError('Enter the medication name from your existing prescription.')
      return
    }
    setItems(prev => [
      ...prev,
      {
        id: 'med-' + Date.now().toString(36),
        name: name.trim(),
        schedule: (schedule ?? t('Once daily (as prescribed)')).trim() || t('Clinician-prescribed schedule'),
        reminderTime,
        takenToday: false,
        notes: notes.trim() || undefined,
      },
    ])
    setName('')
    setNotes('')
    setError('')
  }

  function toggleTaken(id: string) {
    setItems(prev => prev.map(item => (item.id === id ? { ...item, takenToday: !item.takenToday } : item)))
  }

  function removeItem(id: string) {
    setItems(prev => prev.filter(item => item.id !== id))
  }

  return (
    <section className="panel space-y-5" aria-labelledby="med-routine-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="med-routine-heading" className="flex items-center gap-2 text-2xl font-bold">
          <Pill className="shrink-0 text-pine" aria-hidden />
          {t("Medication Routine")}
        </h2>

      </div>

      <p className="rounded-xl border border-blue-200 bg-ice p-4 text-base text-navy">
        {t("Track only your existing clinician-prescribed routine. Winter Heart Shield never recommends medicines, dosages, or schedule changes, and does not send background push or SMS notifications. If you miss a dose, follow your doctor or pharmacist’s instructions—never double a dose on your own.")}
      </p>

      <ul className="space-y-3">
        {items.map(item => (
          <li
            key={item.id}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
              item.takenToday ? 'border-teal-200 bg-teal-50/70' : 'border-blue-100 bg-white'
            }`}
          >
            <div className="flex items-start gap-3">
              <button
                type="button"
                role="checkbox"
                aria-checked={item.takenToday}
                aria-label={display(`${t('Acknowledge')} ${item.name} ${t('taken today')}`)}
                onClick={() => toggleTaken(item.id)}
                className={`inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl border-2 ${
                  item.takenToday
                    ? 'border-pine bg-pine text-white'
                    : 'border-ocean bg-white text-ocean'
                }`}
              >
                {item.takenToday ? <CheckCircle2 size={22} aria-hidden /> : <Circle size={22} aria-hidden />}
              </button>
              <div>
                <p className="text-lg font-bold text-navy">
                  {item.name}

                </p>
                <p className="text-base text-slate-700">
                  {item.schedule} {t("· Planned time:")} {display(formatTime12h(item.reminderTime))}
                </p>
                {item.notes && <p className="text-sm text-slate-600">{item.notes}</p>}
              </div>
            </div>
            <button
              type="button"
              onClick={() => removeItem(item.id)}
              className="control border border-red-200 bg-white text-base text-emergency"
              aria-label={display(`${t('Remove')} ${item.name}`)}
            >
              <Trash2 size={16} aria-hidden />
              {t("Remove")}
            </button>
          </li>
        ))}
      </ul>

      <form onSubmit={handleAdd} className="grid gap-3 rounded-2xl bg-ice/60 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className="text-base font-semibold">{t("Medication name")}</span>
          <input
            type="text"
            className="entry mt-1"
            placeholder={t("Your prescribed medicine")}
            value={name}
            onChange={e => setName(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-base font-semibold">{t("Prescribed schedule")}</span>
          <input
            type="text"
            className="entry mt-1"
            value={schedule ?? t('Once daily (as prescribed)')}
            onChange={e => setSchedule(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-base font-semibold">{t("Reminder time (IST)")}</span>
          <input
            type="time" required
            className="entry mt-1"
            value={reminderTime}
            onChange={e => setReminderTime(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-base font-semibold">{t("Notes (optional)")}</span>
          <input
            type="text"
            className="entry mt-1"
            placeholder={t("e.g. With breakfast")}
            value={notes}
            onChange={e => setNotes(e.target.value)}
          />
        </label>
        {error && (
          <p className="error sm:col-span-2 lg:col-span-4" role="alert">
            {display(error)}
          </p>
        )}
        <div className="sm:col-span-2 lg:col-span-4">
          <button type="submit" className="primary">
            <Plus size={18} aria-hidden />
            {t("Add to routine")}
          </button>
        </div>
      </form>
    </section>
  )
}
