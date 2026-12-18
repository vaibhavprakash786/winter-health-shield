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
  const [open, setOpen] = useState(false)
  return (
    <section className="overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-ice p-5">
        <h2 className="flex items-center gap-2 text-xl font-bold"><Mail aria-hidden />Email preview</h2>
        <button className="primary" aria-expanded={open} onClick={() => {
          if (!open) onPreview(advisory, clock)
          setOpen(!open)
        }}>{open ? 'Close preview' : 'Preview email'}</button>
      </div>
      {open && <article className="space-y-4 p-5 wrap-anywhere sm:p-7">
        <p className="eyebrow"><HeartPulse aria-hidden />Winter Heart Shield</p>
        <p>Environmental check-in</p>
        <p>To {recipient} · Unverified</p>
        <h3 className="text-2xl font-bold">{advisory.title}</h3>
        <p>{city} · {ist(advisory.start)} – {ist(advisory.end)}</p>
        <p className="font-semibold">{advisory.factors.join(' · ')}</p>
        <p>Consider checking in with your family member about their plans. Check local updates together.</p>
        <a className="primary" href={`mailto:${recipient}?subject=Winter%20Heart%20Shield&body=${encodeURIComponent(
          [city, advisory.title, ist(advisory.start) + ' - ' + ist(advisory.end), advisory.factors.join(', '),
            'Please check local updates before heading out.'].join('\n')
        )}`}>Open email app</a>
      </article>}
    </section>
  )
}
