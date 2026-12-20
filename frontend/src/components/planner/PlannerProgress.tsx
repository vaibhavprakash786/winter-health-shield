import { useLanguage } from '../../language'
import { CheckCircle2, Clock, ListChecks } from 'lucide-react'
import { formatTime12h } from '../../planner/ist'
import type { PlanProgress } from '../../planner/types'

export default function PlannerProgress({ progress }: { progress: PlanProgress }) {
  const { t, display } = useLanguage()
  const { totalEnabled, completedCount, remainingCount, percent, nextUpcoming } = progress

  return (
    <section className="panel space-y-4" aria-labelledby="planner-progress-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="planner-progress-heading" className="flex items-center gap-2 text-2xl font-bold">
          <ListChecks className="shrink-0 text-pine" aria-hidden />
          {t("Daily Routine Progress")}
        </h2>
        <span className="rounded-full bg-ice px-4 py-1.5 text-base font-bold text-ocean">
          {display(totalEnabled === 0
            ? 'No activities enabled'
            : `${completedCount} ${t('of')} ${totalEnabled} ${t('activities completed')} — ${percent}%`)}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label={t("Daily routine completion")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-5 w-full overflow-hidden rounded-full bg-blue-100"
      >
        <div
          className="h-full rounded-full bg-pine transition-all duration-300"
          style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-ice p-4">
          <p className="text-base font-semibold text-ocean">{t("Completed")}</p>
          <p className="mt-1 flex items-center gap-2 text-2xl font-bold text-pine">
            <CheckCircle2 size={22} aria-hidden />
            {display(completedCount)}
          </p>
        </div>
        <div className="rounded-xl bg-ice p-4">
          <p className="text-base font-semibold text-ocean">{t("Remaining")}</p>
          <p className="mt-1 text-2xl font-bold text-navy">{display(remainingCount)}</p>
        </div>
        <div className="rounded-xl bg-ice p-4">
          <p className="text-base font-semibold text-ocean">{t("Next upcoming")}</p>
          <p className="mt-1 flex items-start gap-2 text-base font-bold text-navy">
            <Clock size={20} className="mt-1 shrink-0 text-pine" aria-hidden />
            <span>
              {display(nextUpcoming
                ? `${nextUpcoming.custom ? nextUpcoming.title : display(nextUpcoming.title)} (${formatTime12h(nextUpcoming.time)})`
                : totalEnabled === 0
                  ? 'Enable an activity below to build your checklist.'
                  : 'All enabled activities completed for today.')}
            </span>
          </p>
        </div>
      </div>

      <p className="text-base text-slate-700">
        {t("This percentage tracks your daily routine completion only. It is not a medical score or risk prediction, and skipped activities are never penalized.")}
      </p>
    </section>
  )
}
