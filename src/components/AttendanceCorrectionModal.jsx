import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Clock,
  Edit3,
  History,
  LogOut,
  MoreVertical,
  UserX,
  X,
} from 'lucide-react'
import { attendanceApi, getApiErrorMessage } from '../services/api'

const ACTION_META = {
  FORCE_CHECKOUT: {
    title: 'Force Check-out',
    subtitle: 'Close the active attendance session and stop background location tracking.',
    confirmLabel: 'Confirm Force Check-out',
    tone: 'danger',
  },
  MARK_HALF_DAY: {
    title: 'Mark Half-day',
    subtitle: 'Classify attendance as HALF_DAY while preserving original check-in and check-out timestamps.',
    confirmLabel: 'Confirm Mark Half-day',
    tone: 'warn',
  },
  MARK_ABSENT: {
    title: 'Mark Absent',
    subtitle: 'Mark this scheduled workday as ABSENT. Weekly holidays, company holidays, and checked-in sessions are protected.',
    confirmLabel: 'Confirm Mark Absent',
    tone: 'danger',
  },
  CORRECT_ATTENDANCE: {
    title: 'Correct Attendance',
    subtitle: 'Explicitly update effective attendance status with a mandatory audit reason while keeping all original timestamps intact.',
    confirmLabel: 'Save Correction',
    tone: 'primary',
  },
  HISTORY: {
    title: 'Correction History',
    subtitle: 'Append-only audit log of manual administrator attendance changes.',
  },
}

const formatIstDateTime = (value) => {
  if (!value) return '—'
  const dt = new Date(value)
  if (!Number.isFinite(dt.getTime())) return String(value)
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  })
}

export function AttendanceRowActions({ canForceCheckout, onSelect }) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return undefined
    const close = () => setOpen(false)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [open])

  function pick(action, event) {
    event.stopPropagation()
    setOpen(false)
    onSelect(action)
  }

  return (
    <div className="att-actions-menu" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className="att-actions-trigger"
        aria-label="Attendance actions"
        aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setOpen((prev) => !prev) }}
      >
        <MoreVertical size={15} />
      </button>
      {open && (
        <div className="att-actions-dropdown" role="menu">
          <button
            type="button"
            role="menuitem"
            disabled={!canForceCheckout}
            title={canForceCheckout ? 'Force check-out active session' : 'No active open check-in session'}
            onClick={(e) => pick('FORCE_CHECKOUT', e)}
          >
            <LogOut size={13} /> Force Check-out
          </button>
          <button type="button" role="menuitem" onClick={(e) => pick('MARK_HALF_DAY', e)}>
            <Clock size={13} /> Mark Half-day
          </button>
          <button type="button" role="menuitem" onClick={(e) => pick('MARK_ABSENT', e)}>
            <UserX size={13} /> Mark Absent
          </button>
          <button type="button" role="menuitem" onClick={(e) => pick('CORRECT_ATTENDANCE', e)}>
            <Edit3 size={13} /> Correct Attendance
          </button>
          <div className="att-actions-divider" />
          <button type="button" role="menuitem" onClick={(e) => pick('HISTORY', e)}>
            <History size={13} /> View Correction History
          </button>
        </div>
      )}
    </div>
  )
}

export function AttendanceCorrectionModal({ action, target, onClose, onCompleted }) {
  const [reason, setReason] = useState('')
  const [newStatus, setNewStatus] = useState(() => (target?.current_status === 'HALF_DAY' ? 'PRESENT' : 'HALF_DAY'))
  const [checkoutMode, setCheckoutMode] = useState('server') // 'server' | 'custom'
  const [customCheckout, setCustomCheckout] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [historyItems, setHistoryItems] = useState([])
  const [historyLoading, setHistoryLoading] = useState(action === 'HISTORY')

  useEffect(() => {
    if (action !== 'HISTORY' || !target) return undefined
    let active = true
    attendanceApi.correctionHistory({
      employee_id: target.employee_id,
      attendance_date: target.attendance_date,
    })
      .then((items) => {
        if (!active) return
        setHistoryItems(items || [])
        setError('')
      })
      .catch((err) => { if (active) setError(getApiErrorMessage(err)) })
      .finally(() => { if (active) setHistoryLoading(false) })
    return () => { active = false }
  }, [action, target])

  if (!action || !target) return null
  const meta = ACTION_META[action]

  async function handleSubmit(event) {
    event.preventDefault()
    const trimmedReason = reason.trim()
    if (trimmedReason.length < 5) {
      setError('Enter a clear reason of at least 5 characters.')
      return
    }
    if (action === 'FORCE_CHECKOUT' && checkoutMode === 'custom' && !customCheckout) {
      setError('Specify a checkout date and time or switch to current server time.')
      return
    }

    setBusy(true)
    setError('')
    const idempotencyKey = `${action}-${target.employee_id}-${target.attendance_date}-${Date.now()}`
    try {
      let result
      if (action === 'FORCE_CHECKOUT') {
        result = await attendanceApi.forceCheckout({
          employee_id: target.employee_id,
          attendance_date: target.attendance_date,
          ...(target.attendance_record_id ? { attendance_record_id: target.attendance_record_id } : {}),
          ...(checkoutMode === 'custom' ? { checkout_at: customCheckout.replace('T', ' ') } : {}),
          reason: trimmedReason,
          idempotency_key: idempotencyKey,
        })
      } else if (action === 'MARK_HALF_DAY') {
        result = await attendanceApi.markHalfDay({
          employee_id: target.employee_id,
          attendance_date: target.attendance_date,
          ...(target.attendance_record_id ? { attendance_record_id: target.attendance_record_id } : {}),
          reason: trimmedReason,
          idempotency_key: idempotencyKey,
        })
      } else if (action === 'MARK_ABSENT') {
        result = await attendanceApi.markAbsent({
          employee_id: target.employee_id,
          attendance_date: target.attendance_date,
          reason: trimmedReason,
          idempotency_key: idempotencyKey,
        })
      } else if (action === 'CORRECT_ATTENDANCE') {
        result = await attendanceApi.correctAttendance({
          employee_id: target.employee_id,
          attendance_date: target.attendance_date,
          ...(target.attendance_record_id ? { attendance_record_id: target.attendance_record_id } : {}),
          new_status: newStatus,
          reason: trimmedReason,
          idempotency_key: idempotencyKey,
        })
      }
      onCompleted(action, result)
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="att-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose() }}
    >
      <div className="att-modal" role="dialog" aria-modal="true" aria-label={meta.title}>
        <div className="att-modal-head">
          <div>
            <span className="att-eyebrow">ATTENDANCE MANAGEMENT</span>
            <h3>{meta.title}</h3>
            <p>{meta.subtitle}</p>
          </div>
          <button type="button" className="att-modal-close" onClick={onClose} disabled={busy} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="att-modal-summary">
          <div><span>Employee</span><strong>{target.full_name}</strong></div>
          <div><span>Employee ID</span><strong>{target.employee_code}</strong></div>
          <div><span>Office</span><strong>{target.office_name || 'Unassigned'}</strong></div>
          <div><span>Attendance Date</span><strong>{target.attendance_date}</strong></div>
          <div><span>Current Status</span><strong>{String(target.current_status || '—').replaceAll('_', ' ')}</strong></div>
          <div><span>Selected Action</span><strong>{meta.title}</strong></div>
        </div>

        {action === 'HISTORY' ? (
          <div className="att-modal-body">
            {historyLoading ? (
              <p className="att-note">Loading correction history…</p>
            ) : error ? (
              <div className="att-banner att-banner--error" role="alert"><AlertTriangle size={15} /><span>{error}</span></div>
            ) : !historyItems.length ? (
              <p className="att-note">No manual attendance corrections recorded for this employee on {target.attendance_date}.</p>
            ) : (
              <ul className="att-history-list">
                {historyItems.map((item) => (
                  <li key={item.id}>
                    <div className="att-history-top">
                      <span className="att-pill att-pill--corrected">{String(item.action_type).replaceAll('_', ' ')}</span>
                      <small>{formatIstDateTime(item.created_at)}</small>
                    </div>
                    <div className="att-history-change">
                      <strong>{item.previous_status || '—'} → {item.new_status}</strong>
                      {item.new_check_out_at && <span>Check-out recorded: {formatIstDateTime(item.new_check_out_at)}</span>}
                    </div>
                    <p className="att-history-reason">{item.reason}</p>
                    <small className="att-history-actor">
                      By {item.admin_name}{item.admin_role ? ` (${item.admin_role.replace('_', ' ')})` : ''}
                    </small>
                  </li>
                ))}
              </ul>
            )}
            <div className="att-modal-actions">
              <button type="button" className="att-btn" onClick={onClose}>Close</button>
            </div>
          </div>
        ) : (
          <form className="att-modal-body" onSubmit={handleSubmit}>
            {action === 'FORCE_CHECKOUT' && (
              <div className="att-modal-group">
                <label className="att-modal-label">Check-out time</label>
                <div className="att-radio-row">
                  <label>
                    <input
                      type="radio"
                      name="checkoutMode"
                      checked={checkoutMode === 'server'}
                      onChange={() => setCheckoutMode('server')}
                    />
                    Current backend server time
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="checkoutMode"
                      checked={checkoutMode === 'custom'}
                      onChange={() => setCheckoutMode('custom')}
                    />
                    Specify checkout time (IST)
                  </label>
                </div>
                {checkoutMode === 'custom' && (
                  <input
                    type="datetime-local"
                    className="att-modal-input"
                    value={customCheckout}
                    onChange={(e) => setCustomCheckout(e.target.value)}
                    required
                  />
                )}
              </div>
            )}

            {action === 'CORRECT_ATTENDANCE' && (
              <div className="att-modal-group">
                <label className="att-modal-label" htmlFor="att-new-status">New effective status</label>
                <select
                  id="att-new-status"
                  className="att-modal-input"
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                >
                  <option value="PRESENT">PRESENT</option>
                  <option value="HALF_DAY">HALF_DAY</option>
                  <option value="ABSENT">ABSENT</option>
                </select>
              </div>
            )}

            <div className="att-modal-group">
              <label className="att-modal-label" htmlFor="att-correction-reason">
                Reason for correction <em>Required</em>
              </label>
              <textarea
                id="att-correction-reason"
                className="att-modal-textarea"
                rows={3}
                minLength={5}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain why this manual correction is required (audit logged)…"
                required
              />
            </div>

            {error && (
              <div className="att-banner att-banner--error" role="alert">
                <AlertTriangle size={15} />
                <span>{error}</span>
              </div>
            )}

            <div className="att-modal-actions">
              <button type="button" className="att-btn" onClick={onClose} disabled={busy}>Cancel</button>
              <button
                type="submit"
                className={`att-btn ${meta.tone === 'danger' ? 'att-btn--danger' : 'att-btn--primary'}`}
                disabled={busy}
              >
                {busy ? 'Saving…' : meta.confirmLabel}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
