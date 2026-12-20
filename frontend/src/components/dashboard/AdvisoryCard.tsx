import { useLanguage } from '../../language'
import { Clock, HeartPulse, Shirt, Wind, Search, BellRing } from 'lucide-react'
import { ist, type Advisory } from '../../api/dashboard'
import { windowStatus } from '../../api/timeline'

const icons = { clock: Clock, air: Wind, layers: Shirt, care: HeartPulse, check: Search }

export function PrecautionsList({ items }: { items: Advisory['precautions'] }) {
  const { t, advisoryText } = useLanguage()
  return (
    <div className="p-5 sm:p-7">
      <h3 className="mb-4 text-xl font-bold">{t("Suggested precautions")}</h3>
      <ul className="grid gap-4 xl:grid-cols-2">
        {items.map(({ icon, text }, index) => {
          const Icon = icons[icon]
          return <li key={icon + text} className="flex items-start gap-3">
            <Icon aria-hidden className="size-10 shrink-0 rounded-xl bg-teal-50 p-2 text-pine" />
            <span>{index === 0 && <strong>{t("Next step ·")} </strong>}{advisoryText(text)}</span>
          </li>
        })}
      </ul>
    </div>
  )
}

export default function AdvisoryCard({ advisory, clock }: { advisory: Advisory; clock: string }) {
  const { display, t, advisoryText } = useLanguage()
  const routine = advisory.level === 'Routine awareness'
  return (
    <section className="overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
      <div className={`border-l-6 p-5 sm:p-7 ${routine ? 'border-pine bg-teal-50' : 'border-warning bg-orange-50'}`}>
        <p className={`flex flex-wrap items-center gap-2 font-bold ${routine ? 'text-pine' : 'text-warning'}`}>
          <BellRing aria-hidden className="shrink-0" /><span>{display(windowStatus(advisory, clock))}</span> <span>{display(advisory.level)}</span>
        </p>
        <h2 className="my-3 text-2xl font-bold tracking-tight sm:text-3xl">{advisoryText(advisory.title)}</h2>
        <p>{advisoryText(advisory.explanation)}</p>
        {advisory.highlight && <p className="mt-2"><strong>{t("AI-selected factor")}</strong> &middot; {advisoryText(advisory.highlight)}</p>}
        <p className="mt-3 font-semibold">{display(ist(advisory.start))} – {display(ist(advisory.end))}</p>
        <p className="mt-2">{t("Your outdoor preference ·")} {display(advisory.activity)}</p>
      </div>
      {advisory.personalizationNote && <p className="px-5 pt-4 sm:px-7">{advisoryText(advisory.personalizationNote)}</p>}
      {advisory.coverageComplete === false && <p className="px-5 pt-4 text-warning">{t("Forecast coverage is incomplete.")}</p>}
      <PrecautionsList items={advisory.precautions} />
      <details className="border-t border-blue-100 px-5 text-base sm:px-7">
        <summary className="cursor-pointer py-4 font-semibold text-ocean">{t("Advisory details")}</summary>
        <RuleInfo advisory={advisory} />
        <p>{display(advisory.factors.map(advisoryText).join(' · '))}</p>
        <p className="pb-4">{advisory.id} {t("· Issued")} {display(ist(advisory.issued))}</p>
      </details>
    </section>
  )
}

export function RuleInfo({ advisory }: { advisory: Advisory }) {
  const { t } = useLanguage()
  if (!advisory.ruleId && !advisory.ruleVersion) return null
  return <p>{t("Rule")} {advisory.ruleId} {advisory.ruleVersion && 'v' + advisory.ruleVersion}</p>
}
