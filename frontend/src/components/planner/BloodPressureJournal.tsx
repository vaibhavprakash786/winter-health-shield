import { useState, type FormEvent } from 'react'
import { Activity, Pencil, Plus, Trash2 } from 'lucide-react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { DEMO_BP_READINGS } from '../../planner/demoFixtures'
import { istDateKey } from '../../planner/ist'
import type { BloodPressureReading } from '../../planner/types'

export function validateBpInput(input: {
  systolic: string
  diastolic: string
  pulse: string
  date: string
  time: string
}): { error?: string; reading?: Omit<BloodPressureReading, 'id'> } {
  const sys = Number(input.systolic)
  const dia = Number(input.diastolic)
  if (!Number.isInteger(sys) || sys < 50 || sys > 260) {
    return { error: 'Enter a systolic reading between 50 and 260 mmHg.' }
  }
  if (!Number.isInteger(dia) || dia < 30 || dia > 160) {
    return { error: 'Enter a diastolic reading between 30 and 160 mmHg.' }
  }
  if (dia >= sys) {
    return { error: 'Diastolic (bottom number) should be lower than systolic (top number).' }
  }
  let pulseNum: number | undefined
  if (input.pulse.trim() !== '') {
    pulseNum = Number(input.pulse)
    if (!Number.isInteger(pulseNum) || pulseNum < 30 || pulseNum > 220) {
      return { error: 'Enter an optional pulse between 30 and 220 BPM.' }
    }
  }
  if (!input.date || !input.time) {
    return { error: 'Select both measurement date and time.' }
  }
  return {
    reading: {
      systolic: sys,
      diastolic: dia,
      pulse: pulseNum,
      date: input.date,
      time: input.time,
    },
  }
}

export default function BloodPressureJournal() {
  const [readings, setReadings] = useState<BloodPressureReading[]>(DEMO_BP_READINGS)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [systolic, setSystolic] = useState('')
  const [diastolic, setDiastolic] = useState('')
  const [pulse, setPulse] = useState('')
  const [date, setDate] = useState(() => istDateKey())
  const [time, setTime] = useState('08:30')
  const [error, setError] = useState('')

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const result = validateBpInput({ systolic, diastolic, pulse, date, time })
    if (result.error || !result.reading) {
      setError(result.error ?? 'Invalid blood pressure entry.')
      return
    }
    const newReading = result.reading
    if (editingId) {
      setReadings(prev =>
        prev.map(r => (r.id === editingId ? { ...newReading, id: editingId, demo: false } : r)),
      )
      setEditingId(null)
    } else {
      setReadings(prev => [
        ...prev,
        { ...newReading, id: 'bp-' + Date.now().toString(36), demo: false },
      ])
    }
    setSystolic('')
    setDiastolic('')
    setPulse('')
    setError('')
  }

  function startEdit(item: BloodPressureReading) {
    setEditingId(item.id)
    setSystolic(String(item.systolic))
    setDiastolic(String(item.diastolic))
    setPulse(item.pulse != null ? String(item.pulse) : '')
    setDate(item.date)
    setTime(item.time)
    setError('')
  }

  function removeReading(id: string) {
    setReadings(prev => prev.filter(r => r.id !== id))
    if (editingId === id) setEditingId(null)
  }

  const chartData = [...readings]
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .map(r => ({
      label: `${r.date.slice(5)} ${r.time}`,
      systolic: r.systolic,
      diastolic: r.diastolic,
      pulse: r.pulse,
    }))

  return (
    <section className="panel space-y-5" aria-labelledby="bp-journal-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="bp-journal-heading" className="flex items-center gap-2 text-2xl font-bold">
          <Activity className="shrink-0 text-pine" aria-hidden />
          Blood Pressure Journal (Session Preview)
        </h2>
        <span className="rounded-full bg-orange-50 px-3 py-1 text-sm font-bold text-warning">
          Demonstration / Session-only
        </span>
      </div>

      <p className="rounded-xl border border-blue-200 bg-ice p-4 text-base text-navy">
        For privacy, entries here are kept in your current session only and are never saved to
        browser storage. Sample rows below are fictional demonstrations. This log does not
        diagnose blood pressure or recommend medication changes—share readings with your doctor.
      </p>

      <form onSubmit={handleSubmit} className="grid gap-3 rounded-2xl bg-ice/60 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="block">
          <span className="text-base font-semibold">Systolic (mmHg)</span>
          <input
            type="number"
            inputMode="numeric"
            className="entry mt-1"
            placeholder="e.g. 125"
            value={systolic}
            onChange={e => setSystolic(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-base font-semibold">Diastolic (mmHg)</span>
          <input
            type="number"
            inputMode="numeric"
            className="entry mt-1"
            placeholder="e.g. 80"
            value={diastolic}
            onChange={e => setDiastolic(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-base font-semibold">Pulse (BPM, optional)</span>
          <input
            type="number"
            inputMode="numeric"
            className="entry mt-1"
            placeholder="e.g. 72"
            value={pulse}
            onChange={e => setPulse(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-base font-semibold">Date</span>
          <input
            type="date"
            className="entry mt-1"
            value={date}
            onChange={e => setDate(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-base font-semibold">Time</span>
          <input
            type="time"
            className="entry mt-1"
            value={time}
            onChange={e => setTime(e.target.value)}
          />
        </label>
        {error && (
          <p className="error sm:col-span-2 lg:col-span-5" role="alert">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-5">
          <button type="submit" className="primary">
            <Plus size={18} aria-hidden />
            {editingId ? 'Update session reading' : 'Log session reading'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null)
                setSystolic('')
                setDiastolic('')
                setPulse('')
                setError('')
              }}
              className="control border border-slate-300 bg-white text-navy"
            >
              Cancel edit
            </button>
          )}
        </div>
      </form>

      {chartData.length > 0 && (
        <div className="rounded-2xl border border-blue-100 bg-white p-4">
          <h3 className="mb-3 text-lg font-bold text-navy">Session Blood Pressure Trend (mmHg)</h3>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis domain={[40, 200]} tick={{ fontSize: 12 }} unit=" mmHg" />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="systolic"
                  name="Systolic (mmHg)"
                  stroke="#125593"
                  strokeWidth={2.5}
                />
                <Line
                  type="monotone"
                  dataKey="diastolic"
                  name="Diastolic (mmHg)"
                  stroke="#00685f"
                  strokeWidth={2.5}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {readings.length === 0 ? (
        <p className="text-base text-slate-700">No blood pressure readings in this session.</p>
      ) : (
        <ul className="space-y-2">
          {readings.map(r => (
            <li
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-white p-3"
            >
              <div>
                <p className="text-lg font-bold text-navy">
                  {r.systolic}/{r.diastolic} mmHg
                  {r.pulse != null ? ` · Pulse ${r.pulse} BPM` : ''}
                  {r.demo && (
                    <span className="ml-2 rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-bold text-warning">
                      Fictional demo
                    </span>
                  )}
                </p>
                <p className="text-sm text-slate-600">
                  {r.date} at {r.time}
                  {r.notes ? ` · ${r.notes}` : ''}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => startEdit(r)}
                  className="control border border-blue-200 bg-ice text-base text-ocean"
                  aria-label={`Edit reading ${r.systolic}/${r.diastolic}`}
                >
                  <Pencil size={16} aria-hidden />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => removeReading(r.id)}
                  className="control border border-red-200 bg-white text-base text-emergency"
                  aria-label={`Delete reading ${r.systolic}/${r.diastolic}`}
                >
                  <Trash2 size={16} aria-hidden />
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
