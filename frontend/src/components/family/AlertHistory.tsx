import { useLanguage } from '../../language'
import { History } from 'lucide-react'
import { ist } from '../../api/dashboard'
import type { PreviewRecord } from '../../api/notifications'

export default function AlertHistory({ records }: { records: readonly PreviewRecord[] }) {
  const { t, display, advisoryText } = useLanguage()
  return (
    <section className="panel">
      <h2 className="mb-3 flex items-center gap-2 text-xl font-bold"><History aria-hidden />{t("Drafts viewed this session")}</h2>
      {!records.length ? <p>{t("No previews yet. Open an email draft to see it here.")}</p> :
        <ul className="divide-y divide-blue-100">
          {records.map(record => (
            <li key={record.id} className="space-y-1 py-4">
              <p className="font-semibold text-pine">{display(record.channel)} · {display(record.status)}</p>
              <h3 className="font-bold">{advisoryText(record.title)}</h3>
              <p>{display(record.level)} {t("· Checked")} {display(ist(record.timestamp))}</p>
              <p>{t("Advisory period ·")} {display(ist(record.start))} – {display(ist(record.end))}</p>
            </li>
          ))}
        </ul>}
    </section>
  )
}
