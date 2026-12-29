import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

function AttendanceTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return <div className="chart-tooltip"><strong>{label}</strong><span className="tooltip-present">Present <b>{payload[0]?.value}%</b></span><span className="tooltip-absent">Absent <b>{payload[1]?.value}%</b></span></div>
}

export default function AttendanceChart({ data }) {
  return <ResponsiveContainer width="100%" height="100%">
    <BarChart data={data} margin={{ top: 12, right: 4, left: -22, bottom: 0 }} barGap={5}>
      <CartesianGrid stroke="#edf1ef" vertical={false} strokeDasharray="3 5" />
      <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#929e99', fontSize: 11 }} dy={9} />
      <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} axisLine={false} tickLine={false} tick={{ fill: '#a5aeaa', fontSize: 10 }} tickFormatter={(value) => `${value}%`} />
      <Tooltip content={<AttendanceTooltip />} cursor={{ fill: '#f6f8f7' }} />
      <Bar dataKey="present" fill="#37836d" radius={[4, 4, 0, 0]} maxBarSize={18} />
      <Bar dataKey="absent" fill="#d9e8e1" radius={[4, 4, 0, 0]} maxBarSize={18} />
    </BarChart>
  </ResponsiveContainer>
}
