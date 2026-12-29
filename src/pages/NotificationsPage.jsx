import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Check, CheckCheck, ExternalLink, RefreshCw } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { formatRelativeTime, getCategoryMeta } from '../components/notificationMeta'
import { getApiErrorMessage, notificationsApi } from '../services/api'
import './NotificationsPage.css'

const CATEGORY_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'LEAVE_PENDING', label: 'Leave Requests' },
  { key: 'COMP_OFF_PENDING', label: 'Comp-Off' },
  { key: 'ATTENDANCE_EXCEPTION', label: 'Attendance Exceptions' },
  { key: 'FACE_ENROLLMENT_PENDING', label: 'Face Enrollment' },
  { key: 'LIVE_TRACKING_ALERT', label: 'Live Tracking' },
  { key: 'MANUAL_CORRECTION', label: 'Manual Corrections' },
]

export default function NotificationsPage() {
  const navigate = useNavigate()
  const [category, setCategory] = useState('ALL')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [page, setPage] = useState(1)
  const [summary, setSummary] = useState(null)
  const [items, setItems] = useState([])
  const [pagination, setPagination] = useState({ page: 1, total_pages: 1, total: 0 })
  const [storageMode, setStorageMode] = useState('PERSISTENT')
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [sum, list] = await Promise.all([
        notificationsApi.summary(),
        notificationsApi.list({
          category,
          ...(unreadOnly ? { unread_only: 'true' } : {}),
          page,
          limit: 20,
        }),
      ])
      setSummary(sum)
      setItems(list.items || [])
      setPagination(list.pagination || { page: 1, total_pages: 1, total: 0 })
      setStorageMode(list.storage_mode || sum.storage_mode || 'PERSISTENT')
      setUnreadCount(Number(list.unread_count ?? sum.unread_count ?? 0))
    } catch (reason) {
      setError(getApiErrorMessage(reason))
    } finally {
      setLoading(false)
    }
  }, [category, unreadOnly, page])

  useEffect(() => {
    const timer = setTimeout(() => { void load() }, 0)
    return () => clearTimeout(timer)
  }, [load])

  async function markRead(item) {
    if (storageMode !== 'PERSISTENT' || item.is_read) return
    setBusy(String(item.id))
    try {
      await notificationsApi.markRead(item.id)
      await load()
    } catch (reason) {
      setError(getApiErrorMessage(reason))
    } finally {
      setBusy('')
    }
  }

  async function markAll() {
    if (storageMode !== 'PERSISTENT' || unreadCount === 0) return
    setBusy('ALL')
    try {
      await notificationsApi.markAllRead()
      await load()
    } catch (reason) {
      setError(getApiErrorMessage(reason))
    } finally {
      setBusy('')
    }
  }

  return (
    <section className="notif-page">
      <header className="notif-page-head">
        <div>
          <span className="att-eyebrow">Workspace / Notifications</span>
          <h2>Notification Center</h2>
          <p>Live approvals, attendance exceptions, enrollment reminders, and tracking alerts for your authorized offices.</p>
        </div>
        <div className="notif-page-actions">
          <button type="button" className="att-btn" onClick={() => { void load() }} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
          {storageMode === 'PERSISTENT' && (
            <button
              type="button"
              className="att-btn att-btn--primary"
              disabled={busy === 'ALL' || unreadCount === 0}
              onClick={() => { void markAll() }}
            >
              <CheckCheck size={14} /> Mark all as read
            </button>
          )}
        </div>
      </header>

      {storageMode === 'LIVE_FALLBACK' && (
        <div className="att-banner att-banner--info" role="status">
          <AlertTriangle size={15} />
          <span>Showing live pending items from existing modules. Apply migration 034 to persist read/unread status per administrator.</span>
        </div>
      )}

      {error && (
        <div className="att-banner att-banner--error" role="alert">
          <AlertTriangle size={15} />
          <span>{error}</span>
        </div>
      )}

      <div className="notif-kpi-grid">
        <div className="att-kpi"><span>Unread total</span><strong>{unreadCount}</strong></div>
        <div className="att-kpi"><span>Leave requests</span><strong>{summary?.by_category?.LEAVE_PENDING?.unread ?? 0}</strong></div>
        <div className="att-kpi"><span>Comp-Off</span><strong>{summary?.by_category?.COMP_OFF_PENDING?.unread ?? 0}</strong></div>
        <div className="att-kpi"><span>Exceptions</span><strong>{summary?.by_category?.ATTENDANCE_EXCEPTION?.unread ?? 0}</strong></div>
        <div className="att-kpi"><span>Face enrollment</span><strong>{summary?.by_category?.FACE_ENROLLMENT_PENDING?.unread ?? 0}</strong></div>
        <div className="att-kpi"><span>Live tracking</span><strong>{summary?.by_category?.LIVE_TRACKING_ALERT?.unread ?? 0}</strong></div>
      </div>

      <div className="notif-card">
        <div className="notif-filter-bar">
          <div className="notif-pills">
            {CATEGORY_FILTERS.map((cat) => (
              <button
                key={cat.key}
                type="button"
                className={category === cat.key ? 'is-active' : ''}
                onClick={() => { setCategory(cat.key); setPage(1) }}
              >
                {cat.label}
              </button>
            ))}
          </div>
          {storageMode === 'PERSISTENT' && (
            <label className="notif-unread-toggle">
              <input
                type="checkbox"
                checked={unreadOnly}
                onChange={(e) => { setUnreadOnly(e.target.checked); setPage(1) }}
              />
              Unread only
            </label>
          )}
        </div>

        <div className="notif-page-list">
          {loading ? (
            <div className="notif-state">Loading notifications…</div>
          ) : !items.length ? (
            <div className="notif-state">No notifications match the selected filter.</div>
          ) : items.map((item) => {
            const meta = getCategoryMeta(item.category)
            const Icon = meta.icon
            return (
              <article key={item.id} className={`notif-row${item.is_read ? '' : ' is-unread'}`}>
                <span className={`notif-icon notif-icon--${meta.tone}`}><Icon size={16} /></span>
                <div className="notif-row-main">
                  <div className="notif-row-top">
                    <strong>{item.title}</strong>
                    <span className="notif-cat-tag">{meta.label}</span>
                    <small>{formatRelativeTime(item.created_at)}</small>
                  </div>
                  <p>{item.message}</p>
                </div>
                <div className="notif-row-actions">
                  {!item.is_read && storageMode === 'PERSISTENT' && (
                    <button
                      type="button"
                      className="att-btn"
                      disabled={busy === String(item.id)}
                      onClick={() => { void markRead(item) }}
                    >
                      <Check size={13} /> Read
                    </button>
                  )}
                  <button
                    type="button"
                    className="att-btn att-btn--primary"
                    onClick={() => {
                      if (storageMode === 'PERSISTENT' && !item.is_read) {
                        notificationsApi.markRead(item.id).catch(() => {})
                      }
                      navigate(item.target_url || '/')
                    }}
                  >
                    Open <ExternalLink size={13} />
                  </button>
                </div>
              </article>
            )
          })}
        </div>

        {pagination.total_pages > 1 && (
          <div className="att-pagination">
            <span>Page {pagination.page} of {pagination.total_pages} ({pagination.total} total)</span>
            <div>
              <button type="button" className="att-btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
              <button type="button" className="att-btn" disabled={page >= pagination.total_pages} onClick={() => setPage((p) => p + 1)}>Next</button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
