import { useLanguage } from '../../language'
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ForecastEntry } from '../../api/dashboard'

export default function DailyForecastChart({ days, selected, coldDays, choose }: {
  days: ForecastEntry[]; selected: ForecastEntry; coldDays: ForecastEntry[]; choose: (day: ForecastEntry) => void
}) {
  const { t, display } = useLanguage()
  const start = coldDays[0]
  const end = coldDays.at(-1)
  return (
    <div className="h-60 w-full" role="group" aria-label={t("Daily minimum and maximum in Celsius. Select a day below for exact values.")}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={days} margin={{ top: 15, right: 16, bottom: 5 }} onClick={state => {
          const day = days.find(item => item.date === state.activeLabel)
          if (day) choose(day)
        }}>
          <CartesianGrid stroke="#d2e5f3" vertical={false} />
          <XAxis tickFormatter={value => display(String(value))} dataKey="date" stroke="#102e4b" tick={{ fontSize: 14 }} minTickGap={10} />
          <YAxis width={40} unit="°" stroke="#102e4b" tick={{ fontSize: 14 }} />
          <Tooltip labelFormatter={value => display(String(value))} cursor={{ stroke: '#14559a' }} />
          {start && end && <ReferenceArea x1={start.date} x2={end.date} fill="#ffedd5" fillOpacity={0.85} />}
          <ReferenceLine x={selected.date} stroke="#102e4b" strokeDasharray="4 4" />
          <Line name={t("Minimum")} unit="°C" dataKey="lowC" stroke="#14559a" strokeWidth={3} isAnimationActive={false} />
          {days.some(day => day.highC != null) &&
            <Line name={t("Maximum")} unit="°C" dataKey="highC" stroke="#00685f" strokeDasharray="7 4"
              strokeWidth={3} isAnimationActive={false} />}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
