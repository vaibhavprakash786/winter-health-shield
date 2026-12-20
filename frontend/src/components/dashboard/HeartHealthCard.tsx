import { Calendar, ChevronRight, HeartPulse } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAccount } from '../../AccountProvider'
import { formatTime12h } from '../../planner/ist'
import { useDailyPlanner } from '../../planner/useDailyPlanner'

export default function HeartHealthCard() {
  const { session } = useAccount()
  const { progress } = useDailyPlanner(session?.email)

  return (
    <section className="panel space-y-3 border-l-4 border-l-pine" aria-labelledby="today-heart-plan-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="today-heart-plan-heading" className="flex items-center gap-2 text-2xl font-bold">
          <HeartPulse className="shrink-0 text-pine" aria-hidden />
          Today&apos;s Heart Health Plan
        </h2>
        <span className="rounded-full bg-ice px-3 py-1 text-base font-bold text-ocean">
          {progress.percent}% routine completed
        </span>
      </div>

      <p className="text-base">
        <strong>{progress.completedCount}</strong> completed ·{' '}
        <strong>{progress.remainingCount}</strong> remaining of {progress.totalEnabled} enabled
        activities.
      </p>

      <p className="flex items-center gap-2 text-base text-slate-700">
        <Calendar size={18} className="shrink-0 text-pine" aria-hidden />
        <span>
          {progress.nextUpcoming
            ? `Next: ${progress.nextUpcoming.title} (${formatTime12h(progress.nextUpcoming.time)})`
            : progress.totalEnabled === 0
              ? 'No routine activities enabled.'
              : 'All enabled activities completed for today.'}
        </span>
      </p>

      <Link to="/heart-health" className="control bg-pine text-white">
        View Daily Plan
        <ChevronRight size={18} aria-hidden />
      </Link>
    </section>
  )
}
