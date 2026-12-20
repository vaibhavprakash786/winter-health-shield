import { useLanguage } from '../../language'
import { Calendar, ChevronRight, HeartPulse } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAccount } from '../../AccountProvider'
import { formatTime12h } from '../../planner/ist'
import { useDailyPlanner } from '../../planner/useDailyPlanner'

export default function HeartHealthCard() {
  const { t, display } = useLanguage()
  const { session } = useAccount()
  const { progress } = useDailyPlanner(session?.email)

  return (
    <section className="panel space-y-3 border-l-4 border-l-pine" aria-labelledby="today-heart-plan-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="today-heart-plan-heading" className="flex items-center gap-2 text-2xl font-bold">
          <HeartPulse className="shrink-0 text-pine" aria-hidden />
          {t("Today's Heart Health Plan")}
        </h2>
        <span className="rounded-full bg-ice px-3 py-1 text-base font-bold text-ocean">
          {display(progress.percent)}{t("% routine completed")}
        </span>
      </div>

      <p className="text-base">
        <strong>{display(progress.completedCount)}</strong> {t("completed ·")}{' '}
        <strong>{display(progress.remainingCount)}</strong> {t("remaining of")} {display(progress.totalEnabled)} {t("enabled activities.")}
      </p>

      <p className="flex items-center gap-2 text-base text-slate-700">
        <Calendar size={18} className="shrink-0 text-pine" aria-hidden />
        <span>
          {display(progress.nextUpcoming
            ? `${t('Next:')} ${progress.nextUpcoming.custom ? progress.nextUpcoming.title : display(progress.nextUpcoming.title)} (${formatTime12h(progress.nextUpcoming.time)})`
            : progress.totalEnabled === 0
              ? 'No routine activities enabled.'
              : 'All enabled activities completed for today.')}
        </span>
      </p>

      <Link to="/heart-health" className="control bg-pine text-white">
        {t("View Daily Plan")}
        <ChevronRight size={18} aria-hidden />
      </Link>
    </section>
  )
}
