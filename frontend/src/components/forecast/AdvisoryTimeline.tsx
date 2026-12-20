import { useLanguage } from '../../language'
import { BellRing, CalendarClock, Flag } from 'lucide-react'
import { ist, type Advisory } from '../../api/dashboard'
import { timeline, windowStatus } from '../../api/timeline'

export default function AdvisoryTimeline({ advisory, clock }: { advisory: Advisory; clock: string }) {
  const { display, advisoryText } = useLanguage()
  const notice = timeline(advisory, clock)
  if (notice === 'Invalid timing') return <p role="alert">{display(notice)}</p>
  const status = windowStatus(advisory, clock)
  const upcoming = status === 'Upcoming'
  const events = [
    { label: 'Issued', time: advisory.issued, Icon: BellRing },
    { label: 'Period starts', time: advisory.start, Icon: CalendarClock },
    { label: 'Period ends', time: advisory.end, Icon: Flag },
  ].sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
  return (
    <section className="rounded-3xl bg-linear-to-br from-navy to-ocean p-5 text-white sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="max-w-lg">
          <p className="font-bold text-orange-200">{display(advisory.level)}</p>
          {upcoming && <p className="font-bold">{display(status)}</p>}
          <h2 className="mt-2 text-3xl font-bold tracking-tight">{advisoryText(advisory.title)}</h2>
        </div>
        <div className="rounded-2xl bg-white px-5 py-3 text-navy">
          <p className="text-base font-semibold">{display(upcoming ? 'Advance notice' : 'Period status')}</p>
          <strong className="text-3xl text-pine">{display(upcoming ? notice : status)}</strong>
        </div>
      </div>
      <ol className="steps mt-7 grid gap-y-0 md:grid-cols-3">
        {events.map(({ label, time, Icon }) => (
          <li key={label} className="relative flex gap-3 pb-5 last:pb-0 md:flex-col md:pb-0 md:pr-2">
            <span className="z-10 grid size-12 shrink-0 place-items-center rounded-full bg-ice text-ocean">
              <Icon aria-hidden />
            </span>
            <div><strong>{display(label)}</strong><time className="block text-base" dateTime={time}>{display(ist(time))}</time></div>
          </li>
        ))}
      </ol>
    </section>
  )
}
