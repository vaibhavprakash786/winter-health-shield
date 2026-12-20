import { useLanguage } from '../../language'
import { useState } from 'react'
import { apiFetch, cloud } from '../../api/transport'
import type { BloodPressureReading, DailyActivityCompletion, HealthPlannerPreferences, MedicationRoutine } from '../../planner/types'

interface Snapshot {
  day: string
  readings: BloodPressureReading[]
  medications: MedicationRoutine[]
  prefs: HealthPlannerPreferences
  done: Record<string, DailyActivityCompletion>
}

type Action = 'save' | 'restore' | 'delete'

export default function PlannerBackup({ email, snapshot, restore }: {
  email?: string
  snapshot: Snapshot
  restore: (saved: Snapshot) => void
}) {
  const { display, t } = useLanguage()
  const [revision, setRevision] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState('')
  const current = JSON.stringify(snapshot)

  async function run(action: Action) {
    if (busy) return
    if (action === 'delete' && !window.confirm(display('Delete the account backup? Entries on this page will stay.'))) return
    setBusy(true)
    setMessage('')
    try {
      const response = await apiFetch('/api/planner', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountEmail: email, revision,
          snapshot: action === 'restore' ? undefined : action === 'save' ? snapshot : null }),
      })
      const data = await response.json()
      if (!response.ok) {
        setMessage(data.error || 'Please sign in again and retry.')
        return
      }
      if (action === 'restore') {
        if (!data.snapshot) {
          setRevision(null)
          setSaved('')
          setMessage('No backup found. Your current entries are unchanged.')
          return
        }
        if (!window.confirm(display('Replace this page’s entries and checklist with your last account backup?'))) return
        restore(data.snapshot)
      }
      setRevision(data.revision)
      setSaved(action === 'save' ? current : action === 'restore' ? JSON.stringify(data.snapshot) : '')
      setMessage(action === 'restore' ? 'Backup restored.' : action === 'save' ? 'Backup saved.' : 'Backup deleted.')
    } catch {
      setMessage('Could not confirm the change. Check your connection and restore before retrying.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel space-y-3">
    <h2 className="text-2xl font-bold">{t("Your private journal")}</h2>
    <p>{t("The checklist stays in this browser. Readings and medications clear when you leave this page.")}</p>
    {cloud && email && <>
      <p>{t("Save a copy of your readings, medications, checklist settings and today’s progress to your account. Restore it on another device. Only one backup is kept. Daily checkmarks reset at midnight IST.")}</p>
      <div className="flex flex-wrap gap-2">
        <button className="primary" disabled={busy} onClick={() => run('save')}>{t("Save account backup")}</button>
        <button className="control bg-ice text-ocean" disabled={busy} onClick={() => run('restore')}>{t("Restore backup")}</button>
        {revision && <button className="control text-emergency" disabled={busy} onClick={() => run('delete')}>{t("Delete backup")}</button>}
      </div>
      <p role="status">{display(busy ? 'Contacting your account…' : saved && saved !== current ? t('Changes since your last backup.') + ' ' + display(message) : message)}</p>
    </>}
  </section>
}
