import { useLanguage } from '../../language'
import { Camera, ChevronRight, Footprints, Plus, Shirt, Sun } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Advisory, DashboardResponse, ForecastEntry } from '../../api/dashboard'
import { fromDashboard, opportunity, range } from '../../api/sunlight'
import { findStart, hasParticles, overlapMinutes } from '../../api/walk'
import { conditions, recommend } from '../../wardrobe/guidance'
import { istDateKey } from '../../planner/ist'

interface EnvironmentalToolsSectionProps {
  data: DashboardResponse & { advisory: Advisory; forecast: ForecastEntry[] }
  hasSunlightActivity: boolean
  onAddSunlightActivity: () => void
  onAddWalkActivity: () => void
  hasWalkActivity: boolean
}

const timeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
})

export default function EnvironmentalToolsSection({
  data,
  hasSunlightActivity,
  onAddSunlightActivity,
  onAddWalkActivity,
  hasWalkActivity,
}: EnvironmentalToolsSectionProps) {
  const { t, display, advisoryText } = useLanguage()
  // 1. Smart Sunlight Planner integration
  const sunlightPlan = fromDashboard(data)
  const sunlightOpp = opportunity(sunlightPlan)

  // 2. Walk Comparison integration
  const todayKey = istDateKey(data.meta.clock)
  const todayForecast = data.forecast.find(d => istDateKey(d.at) === todayKey) ?? data.forecast[0]
  const futureSlots = (todayForecast?.hourly ?? []).filter(
    h => Date.parse(h.at) > Date.parse(data.meta.clock) && Number.isFinite(h.temperatureC),
  )
  const usualSlot = futureSlots[0]
  const windows =
    todayForecast?.windows ?? (data.advisory.level === 'Routine awareness' ? [] : [data.advisory])
  const walkSearch = usualSlot ? findStart(futureSlots, usualSlot, 8, windows) : null
  const usualOverlap = usualSlot ? overlapMinutes(usualSlot.at, windows) : undefined
  const outdoorUnfavourable =
    data.advisory.level !== 'Routine awareness' || (usualOverlap != null && usualOverlap > 0)

  // 3. Smart Winter Wardrobe integration
  const wardrobeAdvice = recommend(conditions(data, 'Now', false))
  const wardrobeCond = wardrobeAdvice.conditions
  const suggestedLayers = wardrobeAdvice.layers
    .filter(l => !l.optional)
    .slice(0, 4)
    .map(l => l.name)

  return (
    <section className="space-y-4" aria-labelledby="env-tools-heading">
      <h2 id="env-tools-heading" className="text-2xl font-bold">
        {t("Integrated Planning Tools")}
      </h2>
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Smart Sunlight Planner */}
        <article className="panel flex flex-col justify-between space-y-4 border-l-4 border-l-amber-400">
          <div className="space-y-2">
            <h3 className="flex items-center gap-2 text-xl font-bold">
              <Sun className="shrink-0 text-amber-700" aria-hidden />
              {t("Smart Sunlight Planner")}
            </h3>
            {sunlightOpp.hour ? (
              <>
                <p className="font-bold text-pine">{display(range(sunlightOpp.hour))}</p>
                <p className="text-base">
                  {display(sunlightOpp.hour.temperatureC)} °C · US AQI {display(sunlightOpp.hour.usAqi)} ·{' '}
                  {display(sunlightOpp.hour.sunshineMinutes)} {t("min sunshine")}
                </p>
                <p className="text-sm text-slate-700">{advisoryText(sunlightOpp.message)}</p>
              </>
            ) : (
              <>
                <p className="text-base font-semibold text-warning">{advisoryText(sunlightOpp.message)}</p>
                <p className="text-sm text-slate-700">
                  {t("Live daylight recommendations depend on hourly sunshine and UV coverage from the intelligence service.")}
                </p>
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/sunlight" className="control bg-ice text-ocean">
              {t("Open Sunlight Planner")}
              <ChevronRight size={18} aria-hidden />
            </Link>
            {!hasSunlightActivity && (
              <button
                type="button"
                onClick={onAddSunlightActivity}
                className="control border border-ocean bg-white text-ocean"
              >
                <Plus size={18} aria-hidden />
                {t("Add to routine")}
              </button>
            )}
          </div>
        </article>

        {/* Walk Comparison */}
        <article className="panel flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <h3 className="flex items-center gap-2 text-xl font-bold">
              <Footprints className="shrink-0 text-pine" aria-hidden />
              {t("Walk Timing Comparison")}
            </h3>
            {data.weather && data.air && (
              <p className="text-base">
                {t("Current:")} {display(data.weather.temperatureC)} °C · {display(data.air.scale)} {display(data.air.aqi)}
                {display(data.air.pm25 != null ? ` · PM2.5 ${data.air.pm25} µg/m³` : '')}
              </p>
            )}
            {walkSearch?.match ? (
              <p className="text-base font-semibold text-pine">
                {t("Suggested later start:")} {display(timeFmt.format(new Date(walkSearch.match.at)))} IST (
                {display(walkSearch.match.temperatureC)} °C
                {display(hasParticles(walkSearch.match) ? `, PM2.5 ${walkSearch.match.pm25} µg/m³` : '')})
              </p>
            ) : (
              <p className="text-base text-slate-700">
                {display(walkSearch?.reason ?? 'Compare upcoming walk times in Forecast and advisories.')}
              </p>
            )}
            {outdoorUnfavourable && (
              <p className="rounded-xl bg-orange-50 p-3 text-sm font-semibold text-warning">
                {t("Outdoor conditions overlap an advisory period. Consider gentle indoor movement if consistent with your clinician’s recommendations.")}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/forecast" className="control bg-ice text-ocean">
              {t("Compare walk times")}
              <ChevronRight size={18} aria-hidden />
            </Link>
            {!hasWalkActivity && (
              <button
                type="button"
                onClick={onAddWalkActivity}
                className="control border border-ocean bg-white text-ocean"
              >
                <Plus size={18} aria-hidden />
                {t("Add to routine")}
              </button>
            )}
          </div>
        </article>

        {/* Smart Winter Wardrobe */}
        <article className="panel flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <h3 className="flex items-center gap-2 text-xl font-bold">
              <Shirt className="shrink-0 text-pine" aria-hidden />
              {t("Smart Winter Wardrobe")}
            </h3>
            <p className="text-base font-semibold">
              {display(wardrobeCond.temperatureC != null ? `${wardrobeCond.temperatureC} °C` : 'Temp unavailable')}
              {display(wardrobeCond.feelsLike != null ? ` ${t('· Feels like')} ${wardrobeCond.feelsLike} °C` : '')}
            </p>
            {suggestedLayers.length > 0 ? (
              <p className="text-base text-slate-700">
                {t("Suggested layers:")} {display(suggestedLayers.map(value => display(value)).join(' · '))}
              </p>
            ) : (
              <p className="text-base text-slate-700">
                {display(wardrobeAdvice.reasons[0] ?? 'Open the wardrobe planner for layer guidance.')}
              </p>
            )}
            <p className="text-sm text-slate-600">
              {t("Clothing supports comfort and warmth; it cannot guarantee medical safety.")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/wardrobe" className="control bg-pine text-white">
              {t("Open Smart Winter Wardrobe")}
              <ChevronRight size={18} aria-hidden />
            </Link>
            <Link to="/wardrobe#scanner" className="control border border-pine bg-white text-pine">
              <Camera size={18} aria-hidden />
              {t("Scan Outfit")}
            </Link>
          </div>
        </article>
      </div>
    </section>
  )
}
