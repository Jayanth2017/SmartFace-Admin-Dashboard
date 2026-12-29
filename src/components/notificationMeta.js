import {
  AlertTriangle,
  Bell,
  CalendarClock,
  Clock,
  Edit3,
  Radio,
  ScanFace,
} from 'lucide-react'

const CATEGORY_META = {
  LEAVE_PENDING: { label: 'Leave', icon: CalendarClock, tone: 'leave' },
  COMP_OFF_PENDING: { label: 'Comp-Off', icon: Clock, tone: 'compoff' },
  ATTENDANCE_EXCEPTION: { label: 'Exception', icon: AlertTriangle, tone: 'warning' },
  FACE_ENROLLMENT_PENDING: { label: 'Face', icon: ScanFace, tone: 'info' },
  LIVE_TRACKING_ALERT: { label: 'Tracking', icon: Radio, tone: 'danger' },
  MANUAL_CORRECTION: { label: 'Correction', icon: Edit3, tone: 'neutral' },
}

export function getCategoryMeta(category) {
  return CATEGORY_META[category] || { label: 'Alert', icon: Bell, tone: 'neutral' }
}

export function formatRelativeTime(value) {
  if (!value) return '—'
  const dt = new Date(value)
  if (!Number.isFinite(dt.getTime())) return ''
  const diffSec = Math.max(0, Math.floor((Date.now() - dt.getTime()) / 1000))
  if (diffSec < 60) return 'Just now'
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
}
