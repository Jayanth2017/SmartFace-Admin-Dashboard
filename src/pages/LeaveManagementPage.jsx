import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  Eye,
  RefreshCw,
  Search,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import {
  companyHolidayApi,
  getApiErrorMessage,
  leaveApi,
  officesApi,
  weeklyHolidayApi,
} from '../services/api'
import { useAuth } from '../auth/useAuth'
import './LeaveManagementPage.css'

const PAGE_SIZE = 15
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MONTH_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function istToday() {
  return new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10)
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value)
  if (!Number.isFinite(date.getTime())) return value
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: value.length === 10 ? 'UTC' : 'Asia/Kolkata',
  })
}

function splitReasonAndExplanation(raw = '') {
  const parts = String(raw).split(' — ')
  if (parts.length > 1) {
    return { reason: parts[0], explanation: parts.slice(1).join(' — ') }
  }
  return { reason: raw, explanation: '' }
}

function monthBounds(monthStr) {
  const [y, m] = monthStr.split('-').map(Number)
  const first = `${monthStr}-01`
  const nextMonth = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
  const lastDate = new Date(`${nextMonth}T00:00:00Z`)
  lastDate.setUTCDate(lastDate.getUTCDate() - 1)
  return { first, last: lastDate.toISOString().slice(0, 10), year: y, monthIdx: m - 1 }
}

function shiftMonth(monthStr, delta) {
  const [y, m] = monthStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1))
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`
}

function buildCalendarDays(monthStr) {
  const { first, last } = monthBounds(monthStr)
  const startDow = new Date(`${first}T00:00:00Z`).getUTCDay()
  const lead = (startDow + 6) % 7
  const cells = Array(lead).fill(null)
  const cursor = new Date(`${first}T00:00:00Z`)
  const end = new Date(`${last}T00:00:00Z`)
  while (cursor <= end) {
    cells.push(cursor.toISOString().slice(0, 10))
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return cells
}

function getMonthMondays(monthStr) {
  const { first, last } = monthBounds(monthStr)
  const start = new Date(`${first}T00:00:00Z`)
  const end = new Date(`${last}T00:00:00Z`)
  const offsetToMonday = (start.getUTCDay() + 6) % 7
  start.setUTCDate(start.getUTCDate() - offsetToMonday)
  const mondays = []
  while (start <= end) {
    mondays.push(start.toISOString().slice(0, 10))
    start.setUTCDate(start.getUTCDate() + 7)
  }
  return mondays
}

export default function LeaveManagementPage() {
  const { admin } = useAuth()
  const today = useMemo(() => istToday(), [])
  const [view, setView] = useState('table')
  const [requests, setRequests] = useState([])
  const [offices, setOffices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [migrationMissing, setMigrationMissing] = useState(false)
  const [notice, setNotice] = useState('')

  // Filters
  const [search, setSearch] = useState('')
  const [officeId, setOfficeId] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [employeeFilter, setEmployeeFilter] = useState('')
  const [page, setPage] = useState(1)

  // Calendar state
  const [month, setMonth] = useState(() => today.slice(0, 7))
  const [weeklyHolidays, setWeeklyHolidays] = useState([])
  const [companyHolidays, setCompanyHolidays] = useState([])
  const [selectedDay, setSelectedDay] = useState(today)

  // Review modal state
  const [selected, setSelected] = useState(null)
  const [remarks, setRemarks] = useState('')
  const [confirmAction, setConfirmAction] = useState(null)
  const [reviewError, setReviewError] = useState('')
  const [reviewBusy, setReviewBusy] = useState(false)

  const buildListParams = useCallback(() => {
    const params = {}
    if (officeId) params.office_id = officeId
    if (statusFilter) params.status = statusFilter
    if (typeFilter) params.leave_type = typeFilter
    return params
  }, [officeId, statusFilter, typeFilter])

  const loadRequests = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const rows = await leaveApi.list(buildListParams())
      setRequests(rows || [])
      setMigrationMissing(false)
    } catch (requestError) {
      const status = requestError?.response?.status
      if (status === 500) {
        setMigrationMissing(true)
      }
      setError(getApiErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [buildListParams])

  useEffect(() => {
    let active = true
    officesApi.list()
      .then((list) => { if (active) setOffices(list || []) })
      .catch(() => { /* Keep office filter graceful if empty. */ })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    leaveApi.list(buildListParams())
      .then((rows) => {
        if (!active) return
        setRequests(rows || [])
        setMigrationMissing(false)
        setError('')
      })
      .catch((requestError) => {
        if (!active) return
        if (requestError?.response?.status === 500) {
          setMigrationMissing(true)
        }
        setError(getApiErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [buildListParams])

  useEffect(() => {
    if (view !== 'calendar') return undefined
    let active = true
    const officeQuery = officeId ? { office_id: officeId } : {}
    const mondays = getMonthMondays(month)

    Promise.allSettled(
      mondays.map((week_start) => weeklyHolidayApi.list({ week_start, ...officeQuery })),
    ).then((results) => {
      if (!active) return
      const records = results
        .filter((r) => r.status === 'fulfilled')
        .flatMap((r) => r.value?.records || [])
      setWeeklyHolidays(records)
    })

    companyHolidayApi.list({ month, ...officeQuery })
      .then((res) => { if (active) setCompanyHolidays(res || []) })
      .catch(() => { if (active) setCompanyHolidays([]) })

    return () => { active = false }
  }, [view, month, officeId])

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase()
    return requests.filter((req) => {
      if (employeeFilter && String(req.employee_id) !== String(employeeFilter)) return false
      if (!q) return true
      return (
        String(req.full_name || '').toLowerCase().includes(q) ||
        String(req.employee_code || '').toLowerCase().includes(q)
      )
    })
  }, [requests, search, employeeFilter])

  const totalPages = Math.max(1, Math.ceil(filteredRequests.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pagedRows = useMemo(
    () => filteredRequests.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filteredRequests, currentPage],
  )

  const summary = useMemo(() => {
    let pending = 0
    let approved = 0
    let rejected = 0
    const onLeaveToday = new Set()
    for (const req of requests) {
      if (req.status === 'PENDING') pending += 1
      else if (req.status === 'APPROVED') {
        approved += 1
        if (req.start_date <= today && req.end_date >= today) {
          onLeaveToday.add(req.employee_id)
        }
      } else if (req.status === 'REJECTED') rejected += 1
    }
    return { total: requests.length, pending, approved, rejected, onLeaveToday: onLeaveToday.size }
  }, [requests, today])

  const uniqueEmployees = useMemo(() => {
    const map = new Map()
    for (const req of requests) {
      if (!map.has(req.employee_id)) {
        map.set(req.employee_id, { id: req.employee_id, label: `${req.full_name} (${req.employee_code})` })
      }
    }
    return [...map.values()].sort((a, b) => a.label.localeCompare(b.label))
  }, [requests])

  const employeeHistory = useMemo(() => {
    if (!selected) return []
    return requests.filter((req) => req.employee_id === selected.employee_id && req.id !== selected.id)
  }, [requests, selected])

  const calCells = useMemo(() => buildCalendarDays(month), [month])
  const { year: calYear, monthIdx: calMonthIdx } = useMemo(() => monthBounds(month), [month])

  const eventsByDate = useMemo(() => {
    const map = new Map()
    const push = (date, event) => {
      if (!date) return
      const key = String(date).slice(0, 10)
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(event)
    }

    for (const req of filteredRequests) {
      if (req.status !== 'APPROVED' && req.status !== 'PENDING') continue
      const cursor = new Date(`${req.start_date}T00:00:00Z`)
      const end = new Date(`${req.end_date}T00:00:00Z`)
      while (cursor <= end) {
        const d = cursor.toISOString().slice(0, 10)
        if (d.startsWith(month)) {
          push(d, {
            kind: req.status === 'APPROVED' ? 'approved' : 'pending',
            label: `${req.full_name} (${req.leave_type})`,
            request: req,
          })
        }
        cursor.setUTCDate(cursor.getUTCDate() + 1)
      }
    }
    for (const ch of companyHolidays) {
      if (ch.status === 'CANCELLED') continue
      push(ch.holiday_date, {
        kind: 'company',
        label: ch.holiday_name,
      })
    }
    for (const wh of weeklyHolidays) {
      const dateStr = wh.holiday_date ? String(wh.holiday_date).slice(0, 10) : ''
      if (!dateStr.startsWith(month)) continue
      if (employeeFilter && String(wh.employee_id) !== String(employeeFilter)) continue
      push(dateStr, {
        kind: 'weekly',
        label: `${wh.full_name || 'Employee'} (Weekly off)`,
      })
    }
    return map
  }, [filteredRequests, companyHolidays, weeklyHolidays, month, employeeFilter])

  const isSelfRequest = Boolean(
    selected && admin?.role === 'ADMIN' && String(selected.employee_id) === String(admin.id),
  )

  function openRequest(req) {
    setSelected(req)
    setRemarks('')
    setConfirmAction(null)
    setReviewError('')
  }

  function startDecision(decision) {
    setReviewError('')
    if (decision === 'REJECT' && remarks.trim().length < 3) {
      setReviewError('Rejection remarks are required (at least 3 characters).')
      return
    }
    setConfirmAction(decision)
  }

  async function submitDecision() {
    if (!selected || !confirmAction || reviewBusy) return
    setReviewBusy(true)
    setReviewError('')
    try {
      const updated = await leaveApi.review(selected.id, confirmAction, remarks.trim() || undefined)
      setNotice(`Leave request #${updated.id} for ${selected.full_name} was ${updated.status.toLowerCase()}.`)
      setSelected(null)
      setConfirmAction(null)
      setRemarks('')
      await loadRequests()
    } catch (requestError) {
      setReviewError(getApiErrorMessage(requestError))
      setConfirmAction(null)
    } finally {
      setReviewBusy(false)
    }
  }

  const parsedSelectedReason = selected ? splitReasonAndExplanation(selected.reason) : { reason: '', explanation: '' }

  return (
    <main className="lm-page">
      <header className="lm-header">
        <div>
          <span className="lm-eyebrow">Workspace / Leave Management</span>
          <h1>Leave Management</h1>
          <p>
            {admin?.role === 'SUPER_ADMIN'
              ? 'Review employee leave requests and holiday schedules across all offices.'
              : 'Review employee leave requests and holiday schedules for your assigned offices.'}
          </p>
        </div>
        <div className="lm-actions">
          <div className="lm-view-toggle" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={view === 'table'}
              className={view === 'table' ? 'is-active' : ''}
              onClick={() => setView('table')}
            >
              <ClipboardList size={14} /> Requests
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'calendar'}
              className={view === 'calendar' ? 'is-active' : ''}
              onClick={() => setView('calendar')}
            >
              <CalendarDays size={14} /> Calendar
            </button>
          </div>
          <button type="button" className="lm-btn lm-btn--primary" onClick={() => void loadRequests()} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </header>

      {migrationMissing && (
        <div className="lm-banner lm-banner--warning" role="alert">
          <AlertTriangle size={16} />
          <span>
            Leave table <code>employee_leave_requests</code> is not created yet. Once approved and backed up, run{' '}
            <code>npm.cmd run db:migrate:employee-leave</code> from <code>backend/</code>.
          </span>
        </div>
      )}

      {notice && (
        <div className="lm-banner lm-banner--success" role="status">
          <CheckCircle2 size={16} />
          <span>{notice}</span>
        </div>
      )}

      {error && !migrationMissing && (
        <div className="lm-banner lm-banner--error" role="alert">
          <XCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      <section className="lm-summary-grid" aria-label="Leave summary">
        <div className="lm-stat"><span className="lm-stat-icon lm-stat-icon--total"><ClipboardList size={17} /></span><div><strong>{loading ? '…' : summary.total}</strong><span>Total requests</span></div></div>
        <div className="lm-stat"><span className="lm-stat-icon lm-stat-icon--pending"><Clock3 size={17} /></span><div><strong>{loading ? '…' : summary.pending}</strong><span>Pending review</span></div></div>
        <div className="lm-stat"><span className="lm-stat-icon lm-stat-icon--approved"><CheckCircle2 size={17} /></span><div><strong>{loading ? '…' : summary.approved}</strong><span>Approved</span></div></div>
        <div className="lm-stat"><span className="lm-stat-icon lm-stat-icon--rejected"><XCircle size={17} /></span><div><strong>{loading ? '…' : summary.rejected}</strong><span>Rejected</span></div></div>
        <div className="lm-stat"><span className="lm-stat-icon lm-stat-icon--today"><Users size={17} /></span><div><strong>{loading ? '…' : summary.onLeaveToday}</strong><span>On leave today</span></div></div>
      </section>

      {view === 'table' ? (
        <section className="lm-card">
          <div className="lm-filters">
            <label className="lm-search">
              <Search size={14} />
              <input
                value={search}
                onChange={(event) => { setSearch(event.target.value); setPage(1) }}
                placeholder="Search employee name or ID"
              />
            </label>
            <select aria-label="Filter by office" value={officeId} onChange={(e) => { setOfficeId(e.target.value); setPage(1); setLoading(true) }}>
              <option value="">All offices</option>
              {offices.map((office) => (
                <option key={office.id} value={office.id}>{office.office_name}</option>
              ))}
            </select>
            <select aria-label="Filter by status" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); setLoading(true) }}>
              <option value="">All statuses</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <select aria-label="Filter by leave type" value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); setLoading(true) }}>
              <option value="">All types</option>
              <option value="CASUAL">Casual</option>
              <option value="SICK">Sick</option>
              <option value="EARNED">Earned</option>
              <option value="UNPAID">Unpaid</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <div className="lm-table-wrap">
            <table className="lm-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Office</th>
                  <th>Type</th>
                  <th>Start Date</th>
                  <th>End Date</th>
                  <th>Days</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan="9" className="lm-empty">Loading leave requests…</td></tr>
                ) : !pagedRows.length ? (
                  <tr><td colSpan="9" className="lm-empty">No leave requests match your current filters.</td></tr>
                ) : pagedRows.map((req) => (
                  <tr key={req.id}>
                    <td><strong>{req.full_name}</strong><small>{req.employee_code}</small></td>
                    <td>{req.office_name || 'Unassigned'}</td>
                    <td><span className="lm-pill lm-pill--type">{req.leave_type}</span></td>
                    <td>{formatDate(req.start_date)}</td>
                    <td>{formatDate(req.end_date)}</td>
                    <td>{req.leave_days}</td>
                    <td>{formatDate(req.created_at)}</td>
                    <td><span className={`lm-pill lm-pill--${req.status.toLowerCase()}`}>{req.status}</span></td>
                    <td>
                      <button type="button" className="lm-btn lm-btn--quiet" onClick={() => openRequest(req)}>
                        <Eye size={13} /> {req.status === 'PENDING' ? 'Review' : 'View'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="lm-pagination">
            <span>Showing {pagedRows.length} of {filteredRequests.length} request{filteredRequests.length === 1 ? '' : 's'}</span>
            <div>
              <button type="button" className="lm-btn" disabled={currentPage <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
              <button type="button" className="lm-btn" disabled={currentPage >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</button>
            </div>
          </div>
        </section>
      ) : (
        <>
          <section className="lm-card">
            <div className="lm-cal-toolbar">
              <div className="lm-cal-nav">
                <button type="button" className="lm-btn" onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="Previous month">
                  <ChevronLeft size={16} />
                </button>
                <h2>{MONTH_LONG[calMonthIdx]} {calYear}</h2>
                <button type="button" className="lm-btn" onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label="Next month">
                  <ChevronRight size={16} />
                </button>
              </div>
              <div className="lm-actions">
                <select aria-label="Calendar office filter" value={officeId} onChange={(e) => { setOfficeId(e.target.value); setLoading(true) }}>
                  <option value="">All offices</option>
                  {offices.map((office) => (
                    <option key={office.id} value={office.id}>{office.office_name}</option>
                  ))}
                </select>
                <select aria-label="Calendar employee filter" value={employeeFilter} onChange={(e) => setEmployeeFilter(e.target.value)}>
                  <option value="">All employees</option>
                  {uniqueEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>{emp.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="lm-cal-grid">
              {WEEKDAYS.map((day) => (
                <div key={day} className="lm-cal-weekday">{day}</div>
              ))}
              {calCells.map((dateStr, idx) => {
                if (!dateStr) return <div key={`empty-${idx}`} className="lm-cal-cell is-empty" />
                const dayEvents = eventsByDate.get(dateStr) || []
                return (
                  <button
                    key={dateStr}
                    type="button"
                    className={`lm-cal-cell${selectedDay === dateStr ? ' is-selected' : ''}`}
                    onClick={() => setSelectedDay(dateStr)}
                  >
                    <span className="lm-cal-day-num">{Number(dateStr.slice(-2))}</span>
                    {dayEvents.slice(0, 3).map((evt, evtIdx) => (
                      <span key={evtIdx} className={`lm-cal-tag lm-cal-tag--${evt.kind}`}>
                        {evt.label}
                      </span>
                    ))}
                    {dayEvents.length > 3 && (
                      <small style={{ fontSize: 9, color: '#6b7d73' }}>+{dayEvents.length - 3} more</small>
                    )}
                  </button>
                )
              })}
            </div>

            <div className="lm-cal-legend">
              <span><i style={{ background: '#1e7c4c' }} /> Approved leave</span>
              <span><i style={{ background: '#d08214' }} /> Pending leave</span>
              <span><i style={{ background: '#366899' }} /> Weekly holiday</span>
              <span><i style={{ background: '#d48a12' }} /> Company holiday</span>
              <span>Extra admin holidays: pending backend API</span>
            </div>
          </section>

          <section className="lm-day-panel">
            <h3>Events on {formatDate(selectedDay)}</h3>
            {(eventsByDate.get(selectedDay) || []).length === 0 ? (
              <p style={{ margin: 0, fontSize: 12, color: '#7c8d84' }}>No leave requests or holidays recorded on this date.</p>
            ) : (
              <div className="lm-day-events">
                {(eventsByDate.get(selectedDay) || []).map((evt, idx) => (
                  <div key={idx} className="lm-day-event">
                    <span>{evt.label}</span>
                    {evt.request && (
                      <button type="button" className="lm-btn lm-btn--quiet" onClick={() => openRequest(evt.request)}>
                        View
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Detail & Review Modal */}
      {selected && (
        <div className="lm-modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !reviewBusy) setSelected(null) }}>
          <section className="lm-modal" role="dialog" aria-modal="true" aria-label="Leave request details">
            <header className="lm-modal-head">
              <div>
                <span className={`lm-pill lm-pill--${selected.status.toLowerCase()}`}>{selected.status}</span>
                <h2>{selected.full_name}</h2>
                <p>{selected.employee_code}{selected.designation ? ` · ${selected.designation}` : ''} · {selected.office_name || 'Unassigned'}</p>
              </div>
              <button type="button" className="lm-icon-btn" onClick={() => setSelected(null)} disabled={reviewBusy} aria-label="Close">
                <X size={18} />
              </button>
            </header>

            <div className="lm-detail-grid">
              <div className="lm-detail-cell"><label>Leave Type</label><strong>{selected.leave_type}</strong></div>
              <div className="lm-detail-cell"><label>Dates</label><strong>{formatDate(selected.start_date)} – {formatDate(selected.end_date)}</strong></div>
              <div className="lm-detail-cell"><label>Calendar Days</label><strong>{selected.leave_days} day{selected.leave_days === 1 ? '' : 's'}</strong></div>
              <div className="lm-detail-cell"><label>Submitted</label><strong>{formatDate(selected.created_at)}</strong></div>
              <div className="lm-detail-cell"><label>Leave Balance</label><strong>Pending balance API</strong></div>
              <div className="lm-detail-cell"><label>Reviewed At</label><strong>{selected.reviewed_at ? formatDate(selected.reviewed_at) : '—'}</strong></div>
            </div>

            <div className="lm-box">
              <label>Reason</label>
              <div>{parsedSelectedReason.reason}</div>
            </div>
            {parsedSelectedReason.explanation && (
              <div className="lm-box">
                <label>Additional Explanation</label>
                <div>{parsedSelectedReason.explanation}</div>
              </div>
            )}

            {selected.review_remarks && selected.status !== 'PENDING' && (
              <div className="lm-box">
                <label>Admin Remarks</label>
                <div>{selected.review_remarks}</div>
              </div>
            )}

            {employeeHistory.length > 0 && (
              <div className="lm-box">
                <label>Previous Leave Requests ({employeeHistory.length})</label>
                <div className="lm-prev-list">
                  {employeeHistory.slice(0, 6).map((item) => (
                    <div key={item.id} className="lm-prev-item">
                      <span>{formatDate(item.start_date)} – {formatDate(item.end_date)} · {item.leave_type} ({item.leave_days}d)</span>
                      <span className={`lm-pill lm-pill--${item.status.toLowerCase()}`}>{item.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selected.status === 'PENDING' && (
              isSelfRequest ? (
                <div className="lm-banner lm-banner--warning">
                  <AlertTriangle size={15} />
                  <span>You cannot approve or reject your own leave request. Another authorized administrator or SUPER_ADMIN must review it.</span>
                </div>
              ) : (
                <>
                  <div className="lm-box">
                    <label>Review Remarks (Mandatory for Rejection, Optional for Approval)</label>
                    <textarea
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      maxLength={1000}
                      placeholder="Add optional approval notes or required reason for rejection"
                      disabled={reviewBusy}
                    />
                  </div>
                  {reviewError && (
                    <div className="lm-banner lm-banner--error" role="alert">
                      <XCircle size={15} />
                      <span>{reviewError}</span>
                    </div>
                  )}
                  {confirmAction ? (
                    <div className="lm-banner lm-banner--warning">
                      <AlertTriangle size={15} />
                      <span style={{ flex: 1 }}>
                        Confirm {confirmAction === 'APPROVE' ? 'approval' : 'rejection'} of this leave request for <strong>{selected.full_name}</strong>?
                      </span>
                      <button type="button" className="lm-btn lm-btn--quiet" disabled={reviewBusy} onClick={() => setConfirmAction(null)}>Back</button>
                      <button
                        type="button"
                        className={`lm-btn ${confirmAction === 'APPROVE' ? 'lm-btn--primary' : 'lm-btn--danger'}`}
                        disabled={reviewBusy}
                        onClick={() => void submitDecision()}
                      >
                        {reviewBusy ? 'Saving…' : `Confirm ${confirmAction === 'APPROVE' ? 'Approve' : 'Reject'}`}
                      </button>
                    </div>
                  ) : (
                    <div className="lm-modal-actions">
                      <button type="button" className="lm-btn lm-btn--quiet" onClick={() => setSelected(null)}>Close</button>
                      <button type="button" className="lm-btn lm-btn--danger" onClick={() => startDecision('REJECT')}>Reject</button>
                      <button type="button" className="lm-btn lm-btn--primary" onClick={() => startDecision('APPROVE')}>Approve</button>
                    </div>
                  )}
                </>
              )
            )}
          </section>
        </div>
      )}
    </main>
  )
}
