import { useLanguage } from '../../language'
import { useState } from 'react'
import { HeartPulse, Mail } from 'lucide-react'
import { ist, type Advisory } from '../../api/dashboard'
import type { HistoryService } from '../../api/notifications'

export default function NotificationPreview({ recipient, advisory, clock, city, onPreview }: {
  recipient: string
  advisory: Advisory
  clock: string
  city: string
  onPreview: HistoryService['record']
}) {
  const { t, display, advisoryText } = useLanguage()
  const [open, setOpen] = useState(false)
  return (
    <section className="overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-ice p-5">
        <h2 className="flex items-center gap-2 text-xl font-bold"><Mail aria-hidden />{t("Email preview")}</h2>
        <button className="primary" aria-expanded={open} onClick={() => {
          if (!open) onPreview(advisory, clock)
          setOpen(!open)
        }}>{t(open ? 'Close preview' : 'Preview email')}</button>
      </div>
      {open && <article className="space-y-4 p-5 wrap-anywhere sm:p-7">
        <p className="eyebrow"><HeartPulse aria-hidden />Winter Heart Shield</p>
        <p>{t("Environmental check-in")}</p>
        <p>{t("To")} {recipient} {t("· Unverified")}</p>
        <h3 className="text-2xl font-bold">{advisoryText(advisory.title)}</h3>
        <p>{city} · {display(ist(advisory.start))} – {display(ist(advisory.end))}</p>
        <p className="font-semibold">{display(advisory.factors.map(advisoryText).join(' · '))}</p>
        <p>{t("Consider checking in with your family member about their plans. Check local updates together.")}</p>
        <a className="primary" href={`mailto:${recipient}?subject=Winter%20Heart%20Shield&body=${encodeURIComponent(
          [city, advisoryText(advisory.title), ist(advisory.start) + ' - ' + ist(advisory.end), advisory.factors.map(advisoryText).join(', '),
            t('Please check local updates before heading out.')].join('\n')
        )}`}>{t("Open email app")}</a>
      </article>}
    </section>
  )
}
