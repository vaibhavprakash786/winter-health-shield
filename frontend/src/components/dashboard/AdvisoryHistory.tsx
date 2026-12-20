import { useLanguage } from '../../language'
import { apiFetch } from '../../api/transport'

import { useState } from 'react'
import { ist } from '../../api/dashboard'

interface HistoryRecord {
  advisory_id: string
  city: string
  title: string
  level: string
  start_time: string
  end_time: string
  recorded_at: string
}

export default function AdvisoryHistory() {
  const { t, display, advisoryText } = useLanguage()
  const [records, setRecords] = useState<HistoryRecord[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function loadHistory() {
    setLoading(true)
    setError('')
    setRecords(null)

    try {
      const response = await apiFetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })

      if (!response.ok) {
        throw new Error('Unable to load advisory history.')
      }

      const data = await response.json()
      if (!Array.isArray(data.history)) {
        throw new Error('Invalid history response.')
      }

      setRecords(data.history)
    } catch {
      setError('Unable to load advisory history. Please retry.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="panel">
      <h2 className="text-2xl font-bold">{t("Advisory History")}</h2>

      <p className="my-3">
        {t("Review your previous environmental advisories.")}
      </p>

      <button
        type="button"
        className="primary"
        onClick={loadHistory}
        disabled={loading}
      >
        {display(loading ? 'Loading...' : 'View History')}
      </button>

      {error && <p role="alert" className="mt-3 text-warning">{display(error)}</p>}

      {records?.length === 0 && (
        <p className="mt-4">{t("No saved advisories yet.")}</p>
      )}

      <div className="mt-4 space-y-3">
        {records?.map(record => (
          <div key={record.advisory_id} className="rounded-xl border p-4">
            <h3 className="font-bold">{advisoryText(record.title)}</h3>
            <p>{record.city} · {display(record.level)}</p>
            <p>{t("From:")} {display(ist(record.start_time))}</p>
            <p>{t("Until:")} {display(ist(record.end_time))}</p>
            <p className="text-sm">{t("Recorded:")} {display(ist(record.recorded_at))}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
