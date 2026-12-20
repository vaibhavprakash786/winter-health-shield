import { useLanguage } from '../../language'
import { Sun } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { DashboardResponse } from '../../api/dashboard'
import { fromDashboard, opportunity, range } from '../../api/sunlight'

export default function SunlightCard({ data }: { data: DashboardResponse }) {
  const { t, display, advisoryText } = useLanguage()
  const { hour, message } = opportunity(fromDashboard(data))
  return <section className="panel space-y-3 border-l-4 border-l-amber-400">
    <h2 className="flex items-center gap-3 text-2xl font-bold">
      <Sun aria-hidden className="shrink-0 text-amber-700" />{t("Today's Sunlight Opportunity")}
    </h2>
    {hour ? <p>{display(range(hour))} · {display(hour.temperatureC)} °C · US AQI {display(hour.usAqi)} · {display(hour.sunshineMinutes)} {t("min sunshine")}</p>
      : <>
        <p>{advisoryText(message)} {t("No window suggested.")}</p>
        {data.weather && data.air && <p>{t("Current conditions ·")} {display(data.weather.temperatureC)} °C · {display(data.air.scale)} {display(data.air.aqi)}</p>}
      </>}
    <Link className="control bg-ice text-ocean" to="/sunlight">{t("View full plan")}</Link>
  </section>
}
