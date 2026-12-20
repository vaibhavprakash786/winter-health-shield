import { Sun } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { DashboardResponse } from '../../api/dashboard'
import { fromDashboard, opportunity, range } from '../../api/sunlight'

export default function SunlightCard({ data }: { data: DashboardResponse }) {
  const { hour, message } = opportunity(fromDashboard(data))
  return <section className="panel space-y-3 border-l-4 border-l-amber-400">
    <h2 className="flex items-center gap-3 text-2xl font-bold">
      <Sun aria-hidden className="shrink-0 text-amber-700" />Today's Sunlight Opportunity
    </h2>
    {hour ? <p>{range(hour)} · {hour.temperatureC} °C · US AQI {hour.usAqi} · {hour.sunshineMinutes} min sunshine</p>
      : <>
        <p>{message} No window suggested.</p>
        {data.weather && data.air && <p>Current conditions · {data.weather.temperatureC} °C · {data.air.scale} {data.air.aqi}</p>}
      </>}
    <Link className="control bg-ice text-ocean" to="/sunlight">View full plan</Link>
  </section>
}
