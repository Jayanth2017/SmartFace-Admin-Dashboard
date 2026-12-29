import { ArrowDownRight, ArrowUpRight } from 'lucide-react'

export default function StatCard({
  label,
  value,
  subtitle,
  delta,
  deltaLabel = 'vs last period',
  icon: Icon,
  accent = 'green',
  badge,
  loading = false,
}) {
  const isDown = typeof delta === 'string' && delta.startsWith('-')
  return (
    <article className="stat-card">
      <div className="stat-card-top">
        <span>{label}</span>
        {Icon && (
          <span className={`stat-icon stat-icon--${accent}`}>
            <Icon size={17} strokeWidth={1.9} />
          </span>
        )}
      </div>
      <div className="stat-value-row">
        <strong>{loading ? '…' : value}</strong>
        {badge && !loading && <span className="stat-progress">{badge}</span>}
      </div>
      <div className="stat-card-bottom">
        {delta ? (
          <>
            <span className={`stat-delta ${isDown ? 'stat-delta--down' : ''}`}>
              {isDown ? <ArrowDownRight size={14} /> : <ArrowUpRight size={14} />}
              {delta}
            </span>
            <span className="stat-delta-label">{deltaLabel}</span>
          </>
        ) : (
          <span className="stat-delta-label">{subtitle || 'Live backend value'}</span>
        )}
      </div>
    </article>
  )
}
