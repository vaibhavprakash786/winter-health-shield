import { useLanguage } from '../language'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAccount } from '../AccountProvider'
import { EnvironmentalPanel, RefreshForecast } from '../context/EnvironmentalProvider'
import { ist } from '../api/dashboard'
import OtherPeriods from '../components/dashboard/OtherPeriods'
import { PrecautionsList, RuleInfo } from '../components/dashboard/AdvisoryCard'
import AdvisoryTimeline from '../components/forecast/AdvisoryTimeline'
import ForecastExplorer from '../components/forecast/ForecastExplorer'

export default function ForecastPage() {
  const { t, display, advisoryText } = useLanguage()
  const { profile } = useAccount()
  return (
    <div className="space-y-5">
      <Link to="/dashboard" className="inline-flex min-h-12 items-center gap-2 font-semibold text-ocean hover:underline">
        <ArrowLeft aria-hidden /> {t("Back to dashboard")}
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 wrap-anywhere">
          <h1 className="text-3xl font-bold">{t("Forecast and advisories")}</h1>
          <p className="mt-2">{t("Find a warmer start with less PM2.5 and prepare a family note in Hindi or English.")}</p>
          {profile && <p className="font-semibold">{t("Profile city ·")} {profile.city}</p>}
        </div>
        {profile && <RefreshForecast />}
      </div>
      {profile ? <EnvironmentalPanel activity={profile.activity}>
        {({ advisory, forecast, meta, forecastIssued, coldSpell, warnings }) => <>
          <AdvisoryTimeline advisory={advisory} clock={meta.clock} />
          <section className="rounded-2xl border border-blue-100 bg-white shadow-sm">
            <div className="space-y-2 border-b border-blue-100 p-5 sm:p-7">
              <h2 className="text-2xl font-bold">{t("Why this advisory?")}</h2>
              <p>{advisoryText(advisory.explanation)}</p>
              <p className="font-semibold text-pine">{display(advisory.factors.map(advisoryText).join(' · '))}</p>
              <p>{t("Your outdoor preference ·")} {display(advisory.activity)}</p>
            </div>
            <PrecautionsList items={advisory.precautions} />
            <div className="px-5 pb-5 text-base text-slate-700 sm:px-7">
              <RuleInfo advisory={advisory} />
              {advisory.coverageComplete === false && <p className="text-warning">{t("Forecast coverage is incomplete.")}</p>}
              <p>{meta.source} · {advisory.id} {t("· Forecast issued")} {display(forecastIssued ? ist(forecastIssued) : 'unavailable')}</p>
              <p>{t("Forecasts can change. Check local updates before making plans.")}</p>
            </div>
          </section>
          <OtherPeriods data={{ meta, warnings }} />
          <ForecastExplorer meta={meta} days={forecast} advisory={advisory} clock={meta.clock} coldSpell={coldSpell} />
        </>}
      </EnvironmentalPanel> : <section className="panel">
        <h2 className="text-2xl font-bold">{t("Set up your profile")}</h2>
        <p className="my-4">{t("Save your city to see its forecast.")}</p>
        <Link className="primary" to="/profile">{t("Create profile")}</Link>
      </section>}
    </div>
  )
}
