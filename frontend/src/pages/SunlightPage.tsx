import { useLanguage } from '../language'
import { useState } from 'react'
import { ArrowLeft, Copy, Sun, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAccount } from '../AccountProvider'
import { EnvironmentalPanel, RefreshForecast } from '../context/EnvironmentalProvider'
import { ist } from '../api/dashboard'
import { familyPlan, fromDashboard, localDay, opportunity, protection, range, time, type DaylightPlan } from '../api/sunlight'
import DaylightTimeline, { Conditions } from '../components/DaylightTimeline'

function DaylightArc({ plan }: { plan: DaylightPlan }) {
  const { t, display } = useLanguage()
  const { sunrise, sunset } = plan
  if (!sunrise || !sunset) return null
  return <figure className="mx-auto w-full max-w-sm">
    <svg aria-hidden="true" viewBox="0 0 320 105" className="w-full">
      <path d="M12 94 Q160 -70 308 94" fill="none" stroke="#9b6513" strokeWidth="2" strokeDasharray="5 6"/>
      <circle cx="160" cy="35" r="32" fill="#ffedb1"/>
      <circle cx="160" cy="35" r="22" fill="#ffbd32"/>
      <path d="M10 94 Q65 40 154 85 T310 86 V98 H10Z" fill="#a3d9db"/>
      <path d="M10 94 Q65 112 173 78 T310 95 V99 H10Z" fill="#318485"/>
    </svg>
    <figcaption className="flex flex-wrap justify-between gap-2 text-base font-semibold">
      <span>{t("Sunrise")} {display(time(sunrise))}</span><span>{t("Sunset")} {display(time(sunset))}</span>
    </figcaption>
  </figure>
}

export function PlanView({ plan }: { plan: DaylightPlan }) {
  const { display, t, language, advisoryText } = useLanguage()
  const { hour, message } = opportunity(plan)
  const { meta, current } = plan
  const [status, setStatus] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(familyPlan(plan))
      setStatus('Copied. You can paste the plan into a family message.')
    } catch {
      setStatus('Copy unavailable. Select the plan text below to copy it manually.')
    }
  }
  return <>
    <p className="font-semibold">{meta.city} · {localDay(meta.clock, language)} {t("· Last updated")} {display(ist(meta.clock))}</p>
    {plan.warnings.map(w => <p key={w.start + w.title} className="rounded-xl border border-orange-300 bg-orange-50 p-4 text-warning">
      <TriangleAlert aria-hidden className="mr-2 inline" /><strong>{advisoryText(w.title)}</strong> · {display(ist(w.start))} – {display(ist(w.end))}
    </p>)}
    <section className="panel space-y-4 bg-linear-to-br from-amber-50 via-white to-teal-50">
      <div className="grid items-center gap-4 md:grid-cols-2">
        <div>
          <p className="eyebrow"><Sun className="shrink-0 text-amber-700" aria-hidden />{display(meta.simulated ? 'Demo only' : 'Today')}</p>
          <h2 className="my-2 text-3xl font-bold">{display(hour ? range(hour) : 'No window suggested')}</h2>
          <p className={hour ? 'font-semibold text-pine' : 'font-semibold text-warning'}>
            {hour ? t('Favourable daylight opportunity') : advisoryText(message)}
          </p>
        </div>
        <DaylightArc plan={plan} />
      </div>
      {hour && <Conditions hour={hour} />}
      {!hour && current && (current.weather || current.air) && <div className="grid gap-3 md:grid-cols-2">
        {current.weather && <div className="rounded-xl bg-ice p-4">
          <strong>{t("Observed temperature ·")} {display(current.weather.temperatureC)} °C</strong>
          {current.weather.feelsLike != null && <p>{t("Feels like")} {display(current.weather.feelsLike)} °C</p>}
          {current.weather.wind != null && <p>{t("Wind")} {display(current.weather.wind)} km/h</p>}
          <p className="text-base">{display(ist(current.weather.observedAt))}</p>
        </div>}
        {current.air && <div className="rounded-xl bg-ice p-4">
          <strong>{t("Air estimate ·")} {display(current.air.scale)} {display(current.air.aqi)}</strong>
          {current.air.pm25 != null && <p>PM2.5 {display(current.air.pm25)} µg/m³</p>}
          <p className="text-base">{display(ist(current.air.observedAt))}</p>
        </div>}
      </div>}
      <h3 className="text-xl font-bold">{display(hour ? 'Why this time?' : 'Why no suggestion?')}</h3>
      <p>{advisoryText(hour ? message : meta.simulated ? 'Check the forecast and any warnings before choosing another time.'
        : 'Review hourly conditions and warning periods below. Current readings alone cannot establish a suitable time.')}</p>
      <p>{t("A window is a possible time to go outside. It does not prescribe time in direct sun or guarantee medical safety.")}</p>
      <div className="flex flex-wrap gap-3">
        <a className="primary" href="#hours">{t("View hourly conditions")}</a>
        {hour && <button className="control border border-ocean text-ocean" onClick={copy}>
          <Copy aria-hidden size={20} />{t("Copy daylight plan for family")}
        </button>}
      </div>
      {status && <div role="status"><p>{display(status)}</p><p className="select-all whitespace-pre-line">{display(familyPlan(plan))}</p></div>}
    </section>
    <DaylightTimeline plan={plan} />
    <section className="panel space-y-3">
      <h2 className="text-2xl font-bold">{t("Before going outside")}</h2>
      <ul className="list-disc space-y-2 pl-6">
        <li>{t("Wear warm layers and choose a place sheltered from the wind.")}</li>
        <li>{t("Check local air quality and review active and upcoming advisories first.")}</li>
        <li>{display(protection)}</li>
        <li>{t("Follow your clinician’s instructions.")}</li>
      </ul>
      <a className="control text-ocean underline" href="https://www.who.int/news-room/questions-and-answers/item/radiation-the-ultraviolet-(uv)-index">{t("WHO sun protection guidance")}</a>
    </section>
    <section className="panel space-y-2">
      <h2 className="text-2xl font-bold">{t("Data and limitations")}</h2>
      <p>{meta.simulated ? t('Demonstration only · Fictional data') : meta.source} · {display(meta.freshness)}</p>
      <p>{t("Forecast issued")} {display(plan.issued ? ist(plan.issued) : 'at an unknown time')}{t(". All times are in IST.")}</p>
      <p>{t("Sunshine minutes describe the forecast hour. Building shade, wind and pollution at your location can differ. Unknown readings cannot confirm favourable conditions.")}</p>
      <Link to="/dashboard" className="control text-ocean underline">{t("Return to dashboard")}</Link>
    </section>
  </>
}

export default function SunlightPage() {
  const { t } = useLanguage()
  const { profile } = useAccount()
  return <div className="space-y-5">
    <Link to="/dashboard" className="control text-ocean"><ArrowLeft aria-hidden />{t("Back to dashboard")}</Link>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-bold">{t("Smart Sunlight Planner")}</h1>
      {profile && <RefreshForecast />}
    </div>
    {profile ?
      <EnvironmentalPanel activity={profile.activity} historical={data => <PlanView plan={fromDashboard(data)} />}>
        {data => <PlanView plan={fromDashboard(data)} />}
      </EnvironmentalPanel> : <section className="panel">
        <p>{t("Save your city in your health profile to check your local forecast.")}</p>
        <Link to="/profile" className="primary mt-3">{t("Set up your profile")}</Link>
      </section>}
  </div>
}
