import { useLanguage } from '../../language'
import { useState } from 'react'
import { ArrowRight, ChevronDown, Snowflake } from 'lucide-react'
import { Link } from 'react-router-dom'
import { timeline } from '../../api/timeline'
import { analyze } from '../../api/engine'
import { ist, type DashboardResponse } from '../../api/dashboard'
import { useAccount } from '../../AccountProvider'

export default function Hero() {
  const { t, display, advisoryText } = useLanguage()
  const { profile, session } = useAccount()
  const [city, setCity] = useState(profile?.city ?? '')
  const [outlook, setOutlook] = useState<DashboardResponse>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function lookup() {
    if (!city.trim() || busy) return
    setBusy(true)
    setError('')
    setOutlook(undefined)
    try {
      const result = await analyze(AbortSignal.timeout(30000), city.trim())
      if (result.meta.freshness !== 'recent' || !result.weather || !result.air || !result.advisory)
        throw new Error('Fresh observations are unavailable for this city.')
      const status = timeline(result.advisory, result.meta.clock)
      if (status === 'Expired' || status === 'Invalid timing')
        throw new Error('This advisory has expired or its timing is unavailable. Try again later.')
      setOutlook(result)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Try again later.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="winter">
      <div className="wrap grid items-center gap-12 py-14 lg:grid-cols-[1.3fr_1fr] lg:py-24">
        <div>
          <p className="eyebrow"><Snowflake aria-hidden /> {t("Cold and air quality advisories")}</p>
          <h1 className="my-6 text-[clamp(2.25rem,4.8vw,4.25rem)] leading-[1.07] font-bold tracking-[-.055em] text-balance">
            {t("Plan ahead for")} <span className="block text-ocean">{t("winter heart health")}</span>
          </h1>
          <p className="max-w-xl text-xl text-slate-700 sm:text-2xl sm:leading-relaxed">
            {t("Get advance warnings about cold and pollution. Compare the temperature and PM2.5 for two walk times and share a plan with family if you choose.")}
          </p>
          <div className="mt-7 flex flex-wrap gap-2 sm:gap-4">
            <Link className="primary max-sm:gap-1 max-sm:px-3" to={session ? '/dashboard' : '/register'}>{display(session ? 'Dashboard' : 'Get started')} <ArrowRight aria-hidden /></Link>
            <a className="control max-sm:gap-1 max-sm:px-3 border border-ocean bg-white text-ocean hover:bg-ice" href="#how-it-works">
              {t("How it works")} <ChevronDown aria-hidden />
            </a>
          </div>
        </div>
        <aside aria-label={t("City forecast")} className="w-full max-w-[25rem] justify-self-center rounded-3xl border border-white bg-white p-6 shadow-[0_22px_60px_#174e8130] sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold">{t("Check your city")}</h2>
            <span className="rounded-full bg-ice px-3 py-1 text-base font-semibold text-ocean">{t("India")}</span>
          </div>
          <svg aria-hidden="true" viewBox="0 0 320 116" className="mt-5 w-full rounded-t-2xl bg-sky-50">
            <path stroke="#81acc7" strokeDasharray="4 5" fill="none" d="M38 76Q160 18 282 20"/>
            <circle cx="194" cy="30" r="19" fill="#ffdf89"/>
            <circle cx="194" cy="30" r="13" fill="#ffb63f"/>
            <path fill="#c4e3f7" d="M0 107 91 58 133 85 203 43 320 93V116H0Z"/>
            <path fill="white" d="M164 66 203 43 247 62 214 56 207 63 199 54Z"/>
            <path fill="#78babb" d="M0 90Q110 122 193 85T320 82V116H0Z"/>
            {[14, 32, 250, 268, 296].map((x, i) => <path key={x} fill="#116265"
              transform={`translate(${x} ${105 - i % 2 * 7})`} d="M0-42 -9-20H-5L-14-4H-2V4H2V-4H14L5-20H9Z"/>)}
            <path fill="white" d="M0 99Q70 90 160 103T320 94V116H0Z"/>
          </svg>
          <form className="mt-4 space-y-3" onSubmit={event => { event.preventDefault(); void lookup() }}>
            <label className="block font-semibold">{t("Indian city")}
              <input required className="entry mt-1" value={city} disabled={busy} maxLength={100}
                placeholder={t("Enter a city")} onChange={e => { setCity(e.target.value); setOutlook(undefined); setError('') }} />
            </label>
            <button className="primary w-full" disabled={busy || !city.trim()}>{display(busy ? 'Checking conditions...' : 'Get live outlook')}</button>
          </form>
          {error && <p role="alert" className="error">{display(error)}</p>}
          {outlook?.weather && outlook.air && outlook.advisory && <section className="mt-4 space-y-2" aria-live="polite">
            <h3 className="text-xl font-bold">{outlook.meta.city} &middot; {display(outlook.weather.temperatureC)}&deg;C</h3>
            <p>{display(outlook.air.scale)} {display(outlook.air.aqi)} {t("· Checked")} {display(ist(outlook.meta.clock))}</p>
            <div className={outlook.advisory.level === 'Routine awareness' ? 'bg-teal-50 p-3' : 'bg-orange-50 p-3 text-warning'}>
              <strong>{advisoryText(outlook.advisory.title)}</strong>
              <p>{advisoryText(outlook.advisory.explanation)}</p>
              <p>{display(ist(outlook.advisory.start))} {t("to")} {display(ist(outlook.advisory.end))}</p>
            </div>
            <p className="text-base">{t("Regional model estimates. Local ground-station readings may differ.")}</p>
            <a className="underline text-base" href="https://open-meteo.com/en/docs/air-quality-api">CAMS via Open-Meteo</a>
          </section>}
        </aside>
      </div>
    </section>
  )
}
