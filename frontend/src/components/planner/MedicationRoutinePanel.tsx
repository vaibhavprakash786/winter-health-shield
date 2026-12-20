import { useState, type FormEvent } from 'react'
import { CheckCircle2, Circle, Pill, Plus, Trash2 } from 'lucide-react'
import { DEMO_MEDICATIONS } from '../../planner/demoFixtures'
import { formatTime12h } from '../../planner/ist'
import type { MedicationRoutine } from '../../planner/types'

export default function MedicationRoutinePanel() {
  const [items, setItems] = useState<MedicationRoutine[]>(DEMO_MEDICATIONS)
  const [name, setName] = useState('')
  const [schedule, setSchedule] = useState('Once daily (as prescribed)')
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
        schedule: schedule.trim() || 'Clinician-prescribed schedule',
        reminderTime,
        takenToday: false,
        notes: notes.trim() || undefined,
        demo: false,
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
          Medication Routine (Session Preview)
        </h2>
        <span className="rounded-full bg-orange-50 px-3 py-1 text-sm font-bold text-warning">
          Demonstration / Session-only
        </span>
      </div>

      <p className="rounded-xl border border-blue-200 bg-ice p-4 text-base text-navy">
        Track only your existing clinician-prescribed routine. Winter Heart Shield never recommends
        medicines, dosages, or schedule changes, and does not send background push or SMS
        notifications. Entries stay in your current session only and are never saved to browser
        storage. If you miss a dose, follow your doctor or pharmacist’s instructions—never double
        a dose on your own.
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
                aria-label={`Acknowledge ${item.name} taken today`}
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
                  {item.demo && (
                    <span className="ml-2 rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-bold text-warning">
                      Fictional demo
                    </span>
                  )}
                </p>
                <p className="text-base text-slate-700">
                  {item.schedule} · Planned time: {formatTime12h(item.reminderTime)}
                </p>
                {item.notes && <p className="text-sm text-slate-600">{item.notes}</p>}
              </div>
            </div>
            <button
              type="button"
              onClick={() => removeItem(item.id)}
              className="control border border-red-200 bg-white text-base text-emergency"
              aria-label={`Remove ${item.name}`}
            >
              <Trash2 size={16} aria-hidden />
              Remove
            </button>
          </li>
        ))}
      </ul>

      <form onSubmit={handleAdd} className="grid gap-3 rounded-2xl bg-ice/60 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className="text-base font-semibold">Medication name</span>
          <input
            type="text"
            className="entry mt-1"
            placeholder="Your prescribed medicine"
            value={name}
            onChange={e => setName(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-base font-semibold">Prescribed schedule</span>
          <input
            type="text"
            className="entry mt-1"
            value={schedule}
            onChange={e => setSchedule(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-base font-semibold">Reminder time (IST)</span>
          <input
            type="time"
            className="entry mt-1"
            value={reminderTime}
            onChange={e => setReminderTime(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-base font-semibold">Notes (optional)</span>
          <input
            type="text"
            className="entry mt-1"
            placeholder="e.g. With breakfast"
            value={notes}
            onChange={e => setNotes(e.target.value)}
          />
        </label>
        {error && (
          <p className="error sm:col-span-2 lg:col-span-4" role="alert">
            {error}
          </p>
        )}
        <div className="sm:col-span-2 lg:col-span-4">
          <button type="submit" className="primary">
            <Plus size={18} aria-hidden />
            Add to session routine
          </button>
        </div>
      </form>
    </section>
  )
}
