import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  MapPin,
  Radio,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import AttendanceChart from '../components/AttendanceChart'
import AttendanceDonut from '../components/AttendanceDonut'
import AttendanceTrend from '../components/AttendanceTrend'
import StatCard from '../components/StatCard'
import { useAuth } from '../auth/useAuth'
import {
  attendanceApi,
  compOffApi,
  employeesApi,
  getApiErrorMessage,
  leaveApi,
  liveTrackingApi,
  officesApi,
} from '../services/api'
import './DashboardPage.css'

function istToday() {
  return new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10)
}

function addDays(dateStr, delta) {
  const dt = new Date(`${dateStr}T00:00:00Z`)
  dt.setUTCDate(dt.getUTCDate() + delta)
  return dt.toISOString().slice(0, 10)
}

function shortDayLabel(dateStr) {
  const dt = new Date(`${dateStr}T00:00:00Z`)
  return dt.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })
}

function formatTime(iso) {
  if (!iso) return '—'
  const dt = new Date(iso)
  if (!Number.isFinite(dt.getTime())) return '—'
  return dt.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  })
}

function formatShortDate(dateStr) {
  if (!dateStr) return '—'
  const dt = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00Z` : dateStr)
  if (!Number.isFinite(dt.getTime())) return dateStr
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    timeZone: dateStr.length === 10 ? 'UTC' : 'Asia/Kolkata',
  })
}

function initials(name = 'SF') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || 'SF'
}

function greeting() {
  const hour = new Date(Date.now() + 330 * 60 * 1000).getUTCHours()
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}

function SectionHeading({ title, subtitle, action }) {
  return (
    <div className="section-heading">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export default function DashboardPage() {
  const navigate = useNavigate()
  const { admin } = useAuth()
  const today = useMemo(() => istToday(), [])
  const last7Dates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)),
    [today],
  )

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState(null)
  const [error, setError] = useState('')

  const [totalEmployees, setTotalEmployees] = useState(null)
  const [todaySummary, setTodaySummary] = useState(null)
  const [weekSummaries, setWeekSummaries] = useState([])
  const [todayRecords, setTodayRecords] = useState([])
  const [offices, setOffices] = useState([])
  const [leaveRows, setLeaveRows] = useState(null) // null when migration 028 pending
  const [liveRows, setLiveRows] = useState(null) // null when migration 029 pending
  const [pendingCompOffCount, setPendingCompOffCount] = useState(null)

  const fetchDashboard = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true)
    setError('')
    try {
      const [empRes, todaySumRes, attListRes, officeRes, leaveRes, liveRes, compOffRes, weekRes] =
        await Promise.allSettled([
          employeesApi.list({ page: 1, limit: 1 }),
          attendanceApi.summary({ date: today }),
          attendanceApi.list({ date: today, page: 1, limit: 100 }),
          officesApi.list(),
          leaveApi.list({}),
          liveTrackingApi.list({}),
          compOffApi.requests({ status: 'PENDING' }),
          Promise.allSettled(last7Dates.map((date) => attendanceApi.summary({ date }))),
        ])

      if (empRes.status === 'fulfilled') {
        setTotalEmployees(Number(empRes.value?.pagination?.total ?? 0))
      }
      if (todaySumRes.status === 'fulfilled') {
        setTodaySummary(todaySumRes.value)
      } else {
        setError(getApiErrorMessage(todaySumRes.reason))
      }
      if (attListRes.status === 'fulfilled') {
        setTodayRecords(attListRes.value?.records || [])
      }
      if (officeRes.status === 'fulfilled') {
        setOffices(officeRes.value || [])
      }
      if (leaveRes.status === 'fulfilled') {
        setLeaveRows(leaveRes.value || [])
      } else {
        setLeaveRows(null)
      }
      if (liveRes.status === 'fulfilled') {
        setLiveRows(liveRes.value?.employees || [])
      } else {
        setLiveRows(null)
      }
      if (compOffRes.status === 'fulfilled') {
        const list = Array.isArray(compOffRes.value)
          ? compOffRes.value
          : (compOffRes.value?.requests || compOffRes.value?.rows || [])
        setPendingCompOffCount(list.filter((r) => !r.status || r.status === 'PENDING').length)
      } else {
        setPendingCompOffCount(null)
      }
      if (weekRes.status === 'fulfilled') {
        const items = weekRes.value.map((result, idx) => {
          const date = last7Dates[idx]
          if (result.status !== 'fulfilled' || !result.value) {
            return { day: shortDayLabel(date), date, present: 0, absent: 0, rate: 0 }
          }
          const active = Number(result.value.active_employees || 0)
          const presentCount = Number(result.value.employees_present || 0)
          const presentPct = active > 0 ? Math.min(100, Math.round((presentCount / active) * 100)) : 0
          return {
            day: shortDayLabel(date),
            date,
            present: presentPct,
            absent: active > 0 ? Math.max(0, 100 - presentPct) : 0,
            rate: presentPct,
          }
        })
        setWeekSummaries(items)
      }
      setLastUpdated(new Date())
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [today, last7Dates])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) return fetchDashboard(false)
      return undefined
    })
    return () => { active = false }
  }, [fetchDashboard])

  const leaveSummary = useMemo(() => {
    if (!leaveRows) return null
    let pending = 0
    let approved = 0
    let rejected = 0
    const onLeaveToday = new Set()
    const upcoming = []
    for (const row of leaveRows) {
      if (row.status === 'PENDING') pending += 1
      else if (row.status === 'APPROVED') {
        approved += 1
        if (row.start_date <= today && row.end_date >= today) {
          onLeaveToday.add(row.employee_id)
        } else if (row.start_date > today) {
          upcoming.push(row)
        }
      } else if (row.status === 'REJECTED') rejected += 1
    }
    upcoming.sort((a, b) => a.start_date.localeCompare(b.start_date))
    return { pending, approved, rejected, onLeaveToday: onLeaveToday.size, upcoming: upcoming.slice(0, 4) }
  }, [leaveRows, today])

  const activeEmployees = Number(todaySummary?.active_employees ?? 0)
  const enrolledEmployees = Number(todaySummary?.enrolled_employees ?? 0)
  const presentToday = Number(todaySummary?.employees_present ?? 0)
  const onLeaveTodayCount = leaveSummary?.onLeaveToday ?? null
  const absentToday = todaySummary
    ? Math.max(0, activeEmployees - presentToday - (onLeaveTodayCount ?? 0))
    : null
  const presentPct = activeEmployees > 0 ? Math.min(100, Math.round((presentToday / activeEmployees) * 100)) : 0
  const leavePct = activeEmployees > 0 && onLeaveTodayCount != null
    ? Math.min(100 - presentPct, Math.round((onLeaveTodayCount / activeEmployees) * 100))
    : 0
  const absentPct = activeEmployees > 0 ? Math.max(0, 100 - presentPct - leavePct) : 0

  const distribution = useMemo(() => [
    { name: 'Present', value: presentPct, color: '#26745c' },
    ...(leaveSummary ? [{ name: 'Approved leave', value: leavePct, color: '#d48a12' }] : []),
    { name: 'Absent / Pending', value: absentPct, color: '#dce6e0' },
  ], [presentPct, leavePct, absentPct, leaveSummary])

  const weeklyAverage = useMemo(() => {
    if (!weekSummaries.length) return 0
    return Math.round((weekSummaries.reduce((sum, item) => sum + item.rate, 0) / weekSummaries.length) * 10) / 10
  }, [weekSummaries])

  const exceptionsToday = useMemo(
    () => todayRecords.filter((r) => r.attendance_source === 'AUTO_CHECKOUT' || (r.attendance_type === 'CHECK_IN' && r.geofence_verified === false)),
    [todayRecords],
  )

  const officeBreakdown = useMemo(() => {
    const presentByOffice = new Map()
    for (const r of todayRecords) {
      if (!r.office_id) continue
      const key = String(r.office_id)
      if (!presentByOffice.has(key)) presentByOffice.set(key, new Set())
      presentByOffice.get(key).add(r.employee_code)
    }
    return offices.map((office) => ({
      ...office,
      present_today: presentByOffice.get(String(office.id))?.size ?? 0,
    }))
  }, [offices, todayRecords])

  const recentActivity = useMemo(() => {
    const items = todayRecords.slice(0, 6).map((r) => ({
      id: `att-${r.id}`,
      initials: initials(r.full_name),
      name: r.full_name,
      sub: `${r.employee_code} · ${r.office_name || 'Office'}`,
      action: r.attendance_source === 'AUTO_CHECKOUT'
        ? 'Auto check-out'
        : r.attendance_type === 'CHECK_IN'
          ? r.geofence_verified === false ? 'Check-in (geofence flag)' : 'Checked in'
          : 'Checked out',
      tone: r.attendance_source === 'AUTO_CHECKOUT' || (r.attendance_type === 'CHECK_IN' && r.geofence_verified === false)
        ? 'amber'
        : r.attendance_type === 'CHECK_IN'
          ? 'green'
          : 'blue',
      time: formatTime(r.recorded_at),
      meta: r.schedule_name || 'Shift',
    }))
    if (leaveRows) {
      for (const req of leaveRows.slice(0, 3)) {
        items.push({
          id: `lv-${req.id}`,
          initials: initials(req.full_name),
          name: req.full_name,
          sub: `${req.employee_code} · ${req.office_name || 'Office'}`,
          action: `${req.leave_type} leave (${req.status})`,
          tone: req.status === 'PENDING' ? 'amber' : req.status === 'APPROVED' ? 'green' : 'peach',
          time: formatShortDate(req.start_date),
          meta: `${req.leave_days} day${req.leave_days === 1 ? '' : 's'}`,
        })
      }
    }
    return items.slice(0, 8)
  }, [todayRecords, leaveRows])

  const trackingActiveCount = liveRows
    ? liveRows.filter((row) => row.is_tracking || row.tracking_status === 'LIVE').length
    : null
  const trackingLiveNow = liveRows
    ? liveRows.filter((row) => row.tracking_status === 'LIVE').length
    : 0
  const unenrolledCount = todaySummary ? Math.max(0, activeEmployees - enrolledEmployees) : null
  const adminFirstName = (admin?.full_name || admin?.email || 'Admin').split(/[\s@]+/)[0]
  const displayDate = new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(new Date())

  const missingMigrations = []
  if (leaveRows === null && !loading) missingMigrations.push('028 (Leave requests)')
  if (liveRows === null && !loading) missingMigrations.push('029 (Live tracking)')

  return (
    <div className="adm-dash">
      {/* Header */}
      <div className="adm-dash-head">
        <div>
          <p className="adm-dash-date"><CalendarDays size={14} /> {displayDate} · IST</p>
          <h2>
            {greeting()}, {adminFirstName}
            <span className="adm-scope-pill">
              <ShieldCheck size={12} />
              {admin?.role === 'SUPER_ADMIN' ? 'Organization-wide' : 'Assigned offices'}
            </span>
          </h2>
          <p className="adm-dash-sub">
            Live attendance, workforce activity, leave approvals, and office operations.
          </p>
        </div>
        <div className="adm-head-actions">
          <button type="button" className="button-secondary" onClick={() => navigate('/attendance')}>
            <Clock3 size={15} /> Attendance logs
          </button>
          <button
            type="button"
            className="button-primary"
            disabled={refreshing}
            onClick={() => void fetchDashboard(true)}
          >
            <RefreshCw size={15} /> {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <div className="adm-notice adm-notice--error" role="alert">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {missingMigrations.length > 0 && (
        <div className="adm-notice" role="status">
          <AlertTriangle size={16} />
          <span>
            Some dashboard modules are awaiting database migrations: <strong>{missingMigrations.join(', ')}</strong>. Unavailable metrics show <code>—</code> instead of placeholder figures.
          </span>
        </div>
      )}

      {/* KPI Grid */}
      <section className="adm-kpi-grid" aria-label="Key workforce metrics">
        <StatCard
          label="Total employees"
          value={totalEmployees ?? '—'}
          subtitle="All directory records"
          icon={Users}
          accent="green"
          loading={loading}
        />
        <StatCard
          label="Active employees"
          value={todaySummary ? activeEmployees : '—'}
          subtitle={todaySummary ? `${enrolledEmployees} face-enrolled` : 'Pending summary'}
          icon={CheckCircle2}
          accent="teal"
          loading={loading}
        />
        <StatCard
          label="Present today"
          value={todaySummary ? presentToday : '—'}
          badge={todaySummary ? `${presentPct}%` : undefined}
          subtitle={`${Number(todaySummary?.check_ins ?? 0)} check-ins`}
          icon={UserCheck}
          accent="blue"
          loading={loading}
        />
        <StatCard
          label="Absent today"
          value={absentToday ?? '—'}
          subtitle={leaveSummary ? 'Excludes approved leave' : 'Active minus present'}
          icon={UserX}
          accent="orange"
          loading={loading}
        />
        <StatCard
          label="On approved leave"
          value={onLeaveTodayCount ?? '—'}
          subtitle={leaveSummary ? `${leaveSummary.pending} pending review` : 'Migration 028 pending'}
          icon={CalendarDays}
          accent="purple"
          loading={loading}
        />
        <StatCard
          label="Currently tracking"
          value={trackingActiveCount ?? '—'}
          subtitle={liveRows ? `${trackingLiveNow} live · ${liveRows.length} tracked` : 'Migration 029 pending'}
          icon={Radio}
          accent="teal"
          loading={loading}
        />
      </section>

      {/* Attendance Analytics */}
      <section className="adm-analytics-row">
        <article className="panel">
          <SectionHeading
            title="Weekly attendance"
            subtitle="Daily present vs absent rate across the last 7 days (UTC summary dates)"
          />
          <div className="chart-legend">
            <span><i className="legend-present" />Present %</span>
            <span><i className="legend-absent" />Absent %</span>
          </div>
          <div className="weekly-chart">
            <AttendanceChart data={weekSummaries} />
          </div>
        </article>

        <article className="panel">
          <SectionHeading
            title="Attendance status"
            subtitle="Today’s active workforce breakdown"
          />
          <div className="distribution-content">
            <AttendanceDonut
              data={distribution}
              centerValue={`${presentPct}%`}
              centerLabel="Present"
            />
            <div className="distribution-legend">
              {distribution.map((item) => (
                <div key={item.name}>
                  <span><i style={{ background: item.color }} />{item.name}</span>
                  <strong>{item.value}%</strong>
                </div>
              ))}
            </div>
          </div>
          <div className="distribution-foot">
            <span><CheckCircle2 size={14} />{presentToday} of {activeEmployees} active employees checked in</span>
          </div>
        </article>
      </section>

      {/* Trend + Pending Actions */}
      <section className="adm-mid-row">
        <article className="panel">
          <SectionHeading
            title="Attendance trend"
            subtitle="7-day attendance rate from live daily summaries"
          />
          <div className="trend-summary">
            <strong>{weeklyAverage}%</strong>
            <span>7-day average</span>
          </div>
          <div className="trend-chart" style={{ height: 150 }}>
            <AttendanceTrend data={weekSummaries} />
          </div>
        </article>

        <article className="panel">
          <SectionHeading
            title="Pending actions"
            subtitle="Items requiring administrator attention"
          />
          <div className="adm-panel-list">
            <button type="button" className="adm-action-item" onClick={() => navigate('/leave-management')}>
              <div>
                <strong>Pending leave approvals</strong>
                <small>{leaveSummary ? 'Review and approve or reject employee leave requests.' : 'Enable migration 028 to manage leave requests.'}</small>
              </div>
              <span className={`adm-count-badge ${leaveSummary?.pending ? 'adm-count-badge--amber' : ''}`}>
                {leaveSummary ? leaveSummary.pending : '—'}
              </span>
            </button>
            <button type="button" className="adm-action-item" onClick={() => navigate('/comp-off')}>
              <div>
                <strong>Pending Comp-Off requests</strong>
                <small>Earned weekly-off credits awaiting decision.</small>
              </div>
              <span className={`adm-count-badge ${pendingCompOffCount ? 'adm-count-badge--amber' : ''}`}>
                {pendingCompOffCount ?? '—'}
              </span>
            </button>
            <button type="button" className="adm-action-item" onClick={() => navigate('/attendance')}>
              <div>
                <strong>Attendance exceptions today</strong>
                <small>Auto check-outs or unverified geofence check-ins.</small>
              </div>
              <span className={`adm-count-badge ${exceptionsToday.length ? 'adm-count-badge--red' : ''}`}>
                {exceptionsToday.length}
              </span>
            </button>
            <button type="button" className="adm-action-item" onClick={() => navigate('/employees')}>
              <div>
                <strong>Employees pending face enrollment</strong>
                <small>Active accounts without completed biometric registration.</small>
              </div>
              <span className="adm-count-badge">{unenrolledCount ?? '—'}</span>
            </button>
          </div>
        </article>
      </section>

      {/* Leave Summary + Office Overview */}
      <section className="adm-mid-row">
        <article className="panel">
          <SectionHeading
            title="Leave management summary"
            subtitle="Current requests scoped to your office access"
            action={(
              <button type="button" className="text-action" onClick={() => navigate('/leave-management')}>
                Open Leave Management <ArrowRight size={14} />
              </button>
            )}
          />
          {leaveSummary ? (
            <>
              <div className="adm-leave-stats">
                <div className="adm-mini-stat"><span>Pending</span><strong>{leaveSummary.pending}</strong></div>
                <div className="adm-mini-stat"><span>Approved</span><strong>{leaveSummary.approved}</strong></div>
                <div className="adm-mini-stat"><span>Rejected</span><strong>{leaveSummary.rejected}</strong></div>
              </div>
              <div className="adm-panel-list">
                {leaveSummary.upcoming.length === 0 ? (
                  <p className="adm-empty">No upcoming approved employee leaves.</p>
                ) : leaveSummary.upcoming.map((item) => (
                  <div key={item.id} className="adm-action-item" style={{ cursor: 'default' }}>
                    <div>
                      <strong>{item.full_name}</strong>
                      <small>{item.leave_type} · {formatShortDate(item.start_date)} – {formatShortDate(item.end_date)}</small>
                    </div>
                    <span className="adm-status-pill adm-status-pill--live">{item.leave_days}d</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="adm-empty">Leave summary will appear once migration 028 is applied.</p>
          )}
        </article>

        <article className="panel">
          <SectionHeading
            title="Office overview"
            subtitle="Employee headcount and today’s check-ins by office"
            action={admin?.role === 'SUPER_ADMIN' ? (
              <button type="button" className="text-action" onClick={() => navigate('/offices')}>
                Manage offices <ArrowRight size={14} />
              </button>
            ) : null}
          />
          {officeBreakdown.length === 0 ? (
            <p className="adm-empty">{loading ? 'Loading offices…' : 'No offices available for your account.'}</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="adm-office-table">
                <thead>
                  <tr>
                    <th>Office</th>
                    <th>Employees</th>
                    <th>Present Today</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {officeBreakdown.map((office) => (
                    <tr key={office.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                          <Building2 size={14} color="#26745c" />
                          <strong>{office.office_name}</strong>
                        </div>
                      </td>
                      <td>{Number(office.employee_count ?? 0)}</td>
                      <td>{office.present_today}</td>
                      <td>
                        <span className={`adm-status-pill ${office.status === 'ACTIVE' ? 'adm-status-pill--live' : 'adm-status-pill--off'}`}>
                          {office.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>
      </section>

      {/* Recent Activity */}
      <article className="panel">
        <SectionHeading
          title="Recent activity"
          subtitle="Today’s latest check-ins, check-outs, exceptions, and leave requests"
          action={(
            <button type="button" className="text-action" onClick={() => navigate('/attendance')}>
              View attendance <ArrowRight size={14} />
            </button>
          )}
        />
        {recentActivity.length === 0 ? (
          <p className="adm-empty">{loading ? 'Loading activity…' : 'No attendance or leave events recorded today.'}</p>
        ) : (
          <div className="activity-list">
            {recentActivity.map((item) => (
              <div className="activity-row" key={item.id}>
                <div className={`person-avatar avatar-${item.tone}`}>{item.initials}</div>
                <div className="activity-person"><strong>{item.name}</strong><span>{item.sub}</span></div>
                <div className="activity-action">
                  <span className={`activity-status status-${item.tone}`}><span />{item.action}</span>
                  <small>{item.meta}</small>
                </div>
                <div className="activity-time"><strong>{item.time}</strong><span>IST</span></div>
                <span />
              </div>
            ))}
          </div>
        )}
      </article>

      {/* Live Tracking Overview */}
      <section className="panel live-panel">
        <SectionHeading
          title="Live tracking overview"
          subtitle={liveRows ? `${trackingActiveCount} employee${trackingActiveCount === 1 ? '' : 's'} actively sharing location` : 'Waiting for live tracking table (migration 029)'}
          action={(
            <button type="button" className="live-link" onClick={() => navigate('/live-tracking')}>
              View live map <ArrowRight size={15} />
            </button>
          )}
        />
        {!liveRows ? (
          <p className="adm-empty">Live tracking will populate once migration 029 is applied.</p>
        ) : liveRows.length === 0 ? (
          <p className="adm-empty">No employees are currently checked in with active live tracking.</p>
        ) : (
          <>
            <div className="live-table-head">
              <span>EMPLOYEE</span>
              <span>STATUS</span>
              <span>OFFICE</span>
              <span>UPDATED</span>
              <span />
            </div>
            <div className="live-list">
              {liveRows.slice(0, 6).map((person) => {
                const statusLabel = person.tracking_status || 'OFFLINE'
                const pillClass = statusLabel === 'LIVE' || statusLabel === 'ACTIVE'
                  ? 'adm-status-pill--live'
                  : statusLabel === 'STALE'
                    ? 'adm-status-pill--stale'
                    : 'adm-status-pill--off'
                return (
                  <div className="live-row" key={person.employee_id || person.employee_code}>
                    <div className="person-avatar avatar-green">{initials(person.full_name)}</div>
                    <div className="live-person">
                      <strong>{person.full_name}</strong>
                      <span>{person.employee_code}</span>
                    </div>
                    <span className={`adm-status-pill ${pillClass}`}>{statusLabel}</span>
                    <div className="live-location">
                      <MapPin size={14} />
                      <span>{person.office_name || 'Assigned office'}</span>
                    </div>
                    <span className="live-updated">{formatTime(person.last_updated_at || person.captured_at)}</span>
                    <button
                      type="button"
                      className="map-action"
                      aria-label={`View ${person.full_name} on live map`}
                      onClick={() => navigate('/live-tracking')}
                    >
                      <ArrowRight size={16} />
                    </button>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </section>

      <footer className="dashboard-footer">
        <span>
          <Clock3 size={14} />
          {lastUpdated
            ? `Last updated ${lastUpdated.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })} IST`
            : 'Loading dashboard data…'}
        </span>
        <span>
          Live backend data (no mock figures)
          <span className="footer-separator">·</span>
          <button type="button" onClick={() => void fetchDashboard(true)}>Refresh now</button>
        </span>
      </footer>
    </div>
  )
}
