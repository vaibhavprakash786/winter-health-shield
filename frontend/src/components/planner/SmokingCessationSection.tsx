import { useLanguage } from '../../language'
import { useState } from 'react'
import { CheckCircle2, ExternalLink, HeartHandshake } from 'lucide-react'

export default function SmokingCessationSection() {
  const { t, display } = useLanguage()
  const [goalText, setGoalText] = useState('')
  const [smokeFreeToday, setSmokeFreeToday] = useState(false)

  return (
    <section className="panel space-y-4" aria-labelledby="smoking-support-heading">
      <h2 id="smoking-support-heading" className="flex items-center gap-2 text-2xl font-bold">
        <HeartHandshake className="shrink-0 text-pine" aria-hidden />
        {t("Voluntary Smoke-Free Support")}
      </h2>
      <p className="text-base text-slate-800">
        {t("Tobacco smoke and secondhand smoke narrow blood vessels and increase cardiovascular strain, especially in cold winter air. Quitting at any age brings measurable benefits to blood pressure, circulation, and breathing over time.")}
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2 rounded-2xl bg-ice p-4">
          <h3 className="text-lg font-bold text-navy">{t("Benefits of staying smoke-free")}</h3>
          <ul className="list-disc space-y-1 pl-5 text-base">
            <li>{t("Within hours to days, carbon monoxide levels drop and oxygen delivery improves.")}</li>
            <li>{t("Over weeks to months, circulation and stamina gradually improve.")}</li>
            <li>{t("Avoiding indoor smoke also protects family members and older adults at home.")}</li>
          </ul>
        </div>

        <div className="space-y-3 rounded-2xl border border-blue-100 bg-white p-4">
          <h3 className="text-lg font-bold text-navy">{t("Optional session-only goal")}</h3>
          <p className="text-sm text-slate-600">
            {t("This optional check-in stays in your current browser session only and is never shared with family contacts or saved to browser storage.")}
          </p>
          <label className="block">
            <span className="text-base font-semibold">{t("Personal smoke-free goal (optional)")}</span>
            <input
              type="text"
              className="entry mt-1"
              placeholder={t("e.g. Keep living room smoke-free today")}
              value={goalText}
              onChange={e => setGoalText(e.target.value)}
            />
          </label>
          <button
            type="button"
            role="checkbox"
            aria-checked={smokeFreeToday}
            onClick={() => setSmokeFreeToday(v => !v)}
            className={`control border ${
              smokeFreeToday
                ? 'border-pine bg-pine text-white'
                : 'border-ocean bg-white text-ocean'
            }`}
          >
            <CheckCircle2 size={20} aria-hidden />
            {display(smokeFreeToday ? 'Smoke-free acknowledgement recorded for this session' : 'Acknowledge smoke-free day')}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-4 border-t border-blue-100 pt-3 text-base">
        <a
          href="https://www.who.int/health-topics/tobacco"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-semibold text-ocean underline"
        >
          {t("WHO — Tobacco & Heart Health")}
          <ExternalLink size={16} aria-hidden />
        </a>
        <a
          href="https://www.nhp.gov.in/quit-tobacco"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-semibold text-ocean underline"
        >
          {t("India National Tobacco Cessation Resources (mCessation · 1800-11-2356)")}
          <ExternalLink size={16} aria-hidden />
        </a>
      </div>
    </section>
  )
}
