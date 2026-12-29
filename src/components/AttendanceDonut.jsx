import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'

export default function AttendanceDonut({ data, centerValue = '0%', centerLabel = 'Present' }) {
  const hasData = Array.isArray(data) && data.some((entry) => Number(entry.value) > 0)
  const chartData = hasData ? data : [{ name: 'No data', value: 1, color: '#e6ece8' }]
  return (
    <div className="donut-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={chartData}
            dataKey="value"
            nameKey="name"
            innerRadius={54}
            outerRadius={74}
            paddingAngle={hasData ? 3 : 0}
            stroke="none"
            startAngle={90}
            endAngle={-270}
          >
            {chartData.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Pie>
          {hasData && (
            <Tooltip
              formatter={(value) => `${value}%`}
              contentStyle={{ border: '1px solid #dbe3dd', borderRadius: 10, boxShadow: '0 8px 28px #19392c12' }}
            />
          )}
        </PieChart>
      </ResponsiveContainer>
      <div className="donut-center">
        <strong>{centerValue}</strong>
        <span>{centerLabel}</span>
      </div>
    </div>
  )
}
