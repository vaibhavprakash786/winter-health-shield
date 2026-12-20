import { ist, type DashboardResponse } from '../../api/dashboard'
import { windowStatus } from '../../api/timeline'

export default function OtherPeriods({ data }: { data: DashboardResponse }) {
  if (!data.warnings?.length) return null
  const periods = [...data.warnings].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  const statuses = periods.map(period => windowStatus(period, data.meta.clock))
  const active = statuses.filter(status => status === 'Active now').length
  const upcoming = statuses.filter(status => status === 'Upcoming').length
  return <details className="panel">
    <summary className="cursor-pointer text-xl font-bold">
      Other advisory periods ({periods.length})
      <span className="block text-base text-warning">{active} active now &middot; {upcoming} upcoming</span>
    </summary>
    {periods.map((warning, index) => <details key={warning.id} className="mt-3 border-t border-blue-100">
      <summary className="cursor-pointer py-3 font-semibold text-warning">
        {statuses[index]} &middot; {warning.title}
        <span className="block text-base text-navy">{ist(warning.start)} to {ist(warning.end)}</span>
      </summary>
      <p>{warning.explanation}</p>
    </details>)}
  </details>
}
