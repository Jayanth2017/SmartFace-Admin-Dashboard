import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export default function AttendanceTrend({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 10, right: 6, left: -22, bottom: 0 }}>
        <defs>
          <linearGradient id="attendanceFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#26745c" stopOpacity={0.18} />
            <stop offset="95%" stopColor="#26745c" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="#edf1ef" vertical={false} strokeDasharray="3 5" />
        <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} dy={8} />
        <YAxis
          domain={[0, 100]}
          ticks={[0, 50, 100]}
          axisLine={false}
          tickLine={false}
          tick={{ fill: '#64748b', fontSize: 10 }}
          tickFormatter={(value) => `${value}%`}
        />
        <Tooltip
          formatter={(value) => [`${value}%`, 'Attendance']}
          contentStyle={{ border: '1px solid #dbe3dd', borderRadius: 10, boxShadow: '0 8px 28px #19392c12' }}
        />
        <Area
          type="monotone"
          dataKey="rate"
          stroke="#26745c"
          strokeWidth={2.4}
          fill="url(#attendanceFill)"
          activeDot={{ r: 5, fill: '#26745c', stroke: '#fff', strokeWidth: 2 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}
