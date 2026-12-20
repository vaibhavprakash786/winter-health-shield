import { Area, AreaChart, CartesianGrid, ResponsiveContainer, YAxis } from 'recharts'
import type { ForecastEntry } from '../../api/dashboard'

export default function TemperatureChart({ days }: { days: ForecastEntry[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={days} margin={{ left: 6, right: 6, top: 10, bottom: 8 }} accessibilityLayer={false}>
        <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
        <YAxis hide domain={['dataMin - 2', 'dataMax + 2']} />
        <Area dataKey="lowC" type="monotone" stroke="var(--chart-low)" strokeWidth={3} fill="var(--chart-area)"
          isAnimationActive={false} dot={{ r: 5, fill: 'var(--chart-low)' }} />
      </AreaChart>
    </ResponsiveContainer>
  )
}
