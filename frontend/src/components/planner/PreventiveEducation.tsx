import { useLanguage } from '../../language'
import { BookOpen, ExternalLink, ShieldCheck } from 'lucide-react'
import type { HealthProfile } from '../../api/profile'
import { selectPreventiveGuidance } from '../../planner/education'

export default function PreventiveEducation({ profile }: { profile: HealthProfile | null }) {
  const { t, display, language } = useLanguage()
  const cards = selectPreventiveGuidance(profile)
  const hasProfile = Boolean(profile)

  return (
    <section className="panel space-y-5" aria-labelledby="preventive-education-heading">
      <div className="space-y-1">
        <h2 id="preventive-education-heading" className="flex items-center gap-2 text-2xl font-bold">
          <BookOpen className="shrink-0 text-pine" aria-hidden />
          {t("Personalized Preventive Education")}
        </h2>
        <p className="text-base text-slate-700">
          {hasProfile
            ? language === 'hi-IN' ? `सहेजी प्रोफ़ाइल (${profile?.city ?? t('saved location')}) के अनुसार बचाव की जानकारी। यह डॉक्टर की सलाह का विकल्प नहीं है।` : `Educational guidance tailored to your saved profile (${profile?.city ?? 'saved location'}). This is preventive awareness only and does not replace your doctor’s advice.`
            : t('General winter cardiovascular awareness. Sign in and save a health profile to see guidance tailored to your age and disclosed conditions.')}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {cards.map(card => (
          <article
            key={card.id}
            className="flex flex-col justify-between space-y-3 rounded-2xl border border-blue-100 bg-ice/60 p-5"
          >
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold tracking-wide text-pine uppercase">
                  <ShieldCheck size={16} aria-hidden />
                  {display(card.category)}
                </span>
                {card.conditionTag && (
                  <span className="rounded-full bg-white px-3 py-0.5 text-sm font-bold text-ocean">
                    {display(card.conditionTag)}
                  </span>
                )}
              </div>
              <h3 className="text-xl font-bold text-navy">{display(card.title)}</h3>
              <p className="text-base text-slate-800">{display(card.summary)}</p>
              <ul className="list-disc space-y-1 pl-5 text-base text-navy">
                {card.points.map(point => (
                  <li key={point}>{display(point)}</li>
                ))}
              </ul>
            </div>
            <p className="border-t border-blue-100 pt-3 text-sm">
              <a
                href={card.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-ocean underline"
              >
                {display(card.sourceLabel)}
                <ExternalLink size={14} aria-hidden />
              </a>
            </p>
          </article>
        ))}
      </div>
    </section>
  )
}
