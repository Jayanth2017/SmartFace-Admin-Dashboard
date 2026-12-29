import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, Check, CheckCheck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { getApiErrorMessage, notificationsApi } from '../services/api'
import { formatRelativeTime, getCategoryMeta } from './notificationMeta'
import './NotificationBell.css'

const POLL_INTERVAL_MS = 60 * 1000

export default function NotificationBell({ open, onToggle, onClose }) {
  const navigate = useNavigate()
  const [unreadCount, setUnreadCount] = useState(0)
  const [storageMode, setStorageMode] = useState('PERSISTENT')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const wrapRef = useRef(null)

  const refreshSummary = useCallback(async () => {
    try {
      const data = await notificationsApi.summary()
      setUnreadCount(Number(data?.unread_count || 0))
      if (data?.storage_mode) setStorageMode(data.storage_mode)
    } catch {
      // Keep previous badge count silently on transient background polling errors.
    }
  }, [])

  const loadList = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await notificationsApi.list({ limit: 8 })
      setItems(data?.items || [])
      setUnreadCount(Number(data?.unread_count || 0))
      if (data?.storage_mode) setStorageMode(data.storage_mode)
    } catch (reason) {
      setError(getApiErrorMessage(reason))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const initial = setTimeout(() => { void refreshSummary() }, 0)
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshSummary()
      }
    }, POLL_INTERVAL_MS)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refreshSummary()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearTimeout(initial)
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [refreshSummary])

  useEffect(() => {
    if (!open) return undefined
    const timer = setTimeout(() => { void loadList() }, 0)
    const onOutside = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) {
        onClose()
      }
    }
    window.addEventListener('mousedown', onOutside)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('mousedown', onOutside)
    }
  }, [open, loadList, onClose])

  async function handleMarkRead(item, event) {
    event?.stopPropagation()
    if (storageMode !== 'PERSISTENT' || item.is_read) return
    setBusyId(item.id)
    try {
      await notificationsApi.markRead(item.id)
      setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, is_read: true } : row)))
      setUnreadCount((c) => Math.max(0, c - 1))
    } catch (reason) {
      setError(getApiErrorMessage(reason))
    } finally {
      setBusyId(null)
    }
  }

  async function handleMarkAllRead() {
    if (storageMode !== 'PERSISTENT' || unreadCount === 0) return
    setBusyId('ALL')
    try {
      await notificationsApi.markAllRead()
      setItems((prev) => prev.map((row) => ({ ...row, is_read: true })))
      setUnreadCount(0)
    } catch (reason) {
      setError(getApiErrorMessage(reason))
    } finally {
      setBusyId(null)
    }
  }

  async function handleOpenItem(item) {
    if (storageMode === 'PERSISTENT' && !item.is_read) {
      notificationsApi.markRead(item.id).catch(() => {})
      setUnreadCount((c) => Math.max(0, c - 1))
    }
    onClose()
    navigate(item.target_url || '/')
  }

  return (
    <div className="notif-wrap" ref={wrapRef}>
      <button
        type="button"
        className="icon-button notif-bell-btn"
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={open}
        onClick={onToggle}
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="notif-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
        )}
      </button>

      {open && (
        <div className="notif-dropdown" role="dialog" aria-label="Notifications">
          <div className="notif-head">
            <div>
              <strong>Notifications</strong>
              <span>{unreadCount} unread</span>
            </div>
            {storageMode === 'PERSISTENT' && unreadCount > 0 && (
              <button
                type="button"
                className="notif-mark-all"
                disabled={busyId === 'ALL'}
                onClick={() => { void handleMarkAllRead() }}
              >
                <CheckCheck size={13} /> Mark all read
              </button>
            )}
          </div>

          {storageMode === 'LIVE_FALLBACK' && (
            <div className="notif-fallback-note">
              Showing live pending items. Apply migration 034 to enable read tracking.
            </div>
          )}

          <div className="notif-list">
            {loading ? (
              <div className="notif-state">Loading notifications…</div>
            ) : error ? (
              <div className="notif-state notif-state--error">{error}</div>
            ) : !items.length ? (
              <div className="notif-state">You’re all caught up. No pending alerts right now.</div>
            ) : (
              items.map((item) => {
                const meta = getCategoryMeta(item.category)
                const Icon = meta.icon
                return (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    className={`notif-item${item.is_read ? '' : ' is-unread'}`}
                    onClick={() => { void handleOpenItem(item) }}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') void handleOpenItem(item) }}
                  >
                    <span className={`notif-icon notif-icon--${meta.tone}`}>
                      <Icon size={15} />
                    </span>
                    <div className="notif-content">
                      <div className="notif-title-row">
                        <strong>{item.title}</strong>
                        <small>{formatRelativeTime(item.created_at)}</small>
                      </div>
                      <p>{item.message}</p>
                    </div>
                    {!item.is_read && storageMode === 'PERSISTENT' && (
                      <button
                        type="button"
                        className="notif-read-btn"
                        title="Mark as read"
                        aria-label={`Mark "${item.title}" as read`}
                        disabled={busyId === item.id}
                        onClick={(e) => { void handleMarkRead(item, e) }}
                      >
                        <Check size={13} />
                      </button>
                    )}
                  </div>
                )
              })
            )}
          </div>

          <div className="notif-foot">
            <button
              type="button"
              onClick={() => { onClose(); navigate('/notifications') }}
            >
              View all notifications
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
