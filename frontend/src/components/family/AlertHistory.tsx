import { History } from 'lucide-react'
import { ist } from '../../api/dashboard'
import type { PreviewRecord } from '../../api/notifications'

export default function AlertHistory({ records }: { records: readonly PreviewRecord[] }) {
  return (
    <section className="panel">
      <h2 className="mb-3 flex items-center gap-2 text-xl font-bold"><History aria-hidden />Simulated alert history</h2>
      {!records.length ? <p>No previews yet. Open a sample email to see it here.</p> :
        <ul className="divide-y divide-blue-100">
          {records.map(record => (
            <li key={record.id} className="space-y-1 py-4">
              <p className="font-semibold text-pine">{record.channel} · {record.status}</p>
              <h3 className="font-bold">{record.title}</h3>
              <p>{record.level} · Demo clock {ist(record.timestamp)}</p>
              <p>Advisory period · {ist(record.start)} – {ist(record.end)}</p>
            </li>
          ))}
        </ul>}
    </section>
  )
}
