import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Circle, CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  AlertTriangle,
  Clock3,
  Crosshair,
  History,
  ListChecks,
  Map as MapIcon,
  MapPin,
  Pause,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Users,
  WifiOff,
} from 'lucide-react'
import { employeesApi, getApiErrorMessage, liveTrackingApi } from '../services/api'
import { useAuth } from '../auth/useAuth'
import './LiveTrackingPage.css'

const DEFAULT_CENTER = [20.5937, 78.9629]
const POLL_INTERVAL_MS = 15_000

const STATUS_META = {
  LIVE: { label: 'Live', color: '#1f8a55', cls: 'live' },
  STALE: { label: 'Stale', color: '#d08214', cls: 'stale' },
  OFFLINE: { label: 'Offline', color: '#6d7c75', cls: 'offline' },
  WAITING: { label: 'Waiting for GPS', color: '#2d5f94', cls: 'waiting' },
  STOPPED: { label: 'Checked out', color: '#8c9690', cls: 'stopped' },
}

const officePinIcon = L.divIcon({
  className: 'lt-office-pin',
  html: '<span></span>',
  iconSize: [12, 12],
  iconAnchor: [6, 6],
})
const checkInIcon = L.divIcon({ className: '', html: '<div class="lt-pin-check-in"></div>', iconSize: [16, 16], iconAnchor: [8, 8] })
const checkOutIcon = L.divIcon({ className: '', html: '<div class="lt-pin-check-out"></div>', iconSize: [16, 16], iconAnchor: [8, 8] })
const stopIcon = L.divIcon({ className: '', html: '<div class="lt-pin-stop">P</div>', iconSize: [18, 18], iconAnchor: [9, 9] })
const lastIcon = L.divIcon({ className: '', html: '<div class="lt-pin-last"></div>', iconSize: [18, 18], iconAnchor: [9, 9] })
const playbackIcon = L.divIcon({ className: '', html: '<div class="lt-pin-playback"></div>', iconSize: [22, 22], iconAnchor: [11, 11] })

const istToday = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10)

function formatDurationSeconds(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0))
  const hrs = Math.floor(total / 3600)
  const mins = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m`
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, '0')}s`
  return `${secs}s`
}

function getInitials(name = '') {
  return name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || 'SF'
}

function formatRelativeAge(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return 'No fix yet'
  if (seconds < 10) return 'Just now'
  if (seconds < 60) return `${seconds}s ago`
  const mins = Math.floor(seconds / 60)
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  return `${hrs}h ${mins % 60}m ago`
}

function formatDurationMinutes(minutes) {
  if (minutes == null || !Number.isFinite(minutes)) return '—'
  const hrs = Math.floor(minutes / 60)
  const mins = minutes % 60
  return `${hrs}h ${String(mins).padStart(2, '0')}m`
}

function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return value
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  })
}

function formatTimeOnly(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return value
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'Asia/Kolkata',
  })
}

function createEmployeeIcon(employee, selected) {
  const statusClass = STATUS_META[employee.tracking_status]?.cls || 'offline'
  return L.divIcon({
    className: 'lt-emp-pin',
    html: `<div class="lt-pin-inner status-${statusClass}${selected ? ' is-selected' : ''}">${getInitials(employee.full_name)}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  })
}

function MapViewportController({ selected, fitPoints, fitKey }) {
  const map = useMap()
  const didInitialFitRef = useRef(false)

  useEffect(() => {
    if (selected && selected.latitude != null && selected.longitude != null) {
      map.flyTo([selected.latitude, selected.longitude], Math.max(map.getZoom(), 15), { duration: 0.5 })
    }
  }, [map, selected])

  useEffect(() => {
    if (!fitPoints.length) return
    if (!didInitialFitRef.current || fitKey > 0) {
      didInitialFitRef.current = true
      const bounds = L.latLngBounds(fitPoints)
      map.fitBounds(bounds, { padding: [46, 46], maxZoom: 16 })
    }
  }, [map, fitPoints, fitKey])

  return null
}

function RouteOverlay({ session, points, stops, playbackPoint, lastPoint }) {
  const polylinePositions = useMemo(() => points.map((pt) => [pt.latitude, pt.longitude]), [points])
  return (
    <>
      {polylinePositions.length > 1 && (
        <Polyline
          positions={polylinePositions}
          pathOptions={{ color: '#26745c', weight: 3.5, opacity: 0.78, dashArray: '6 5' }}
        />
      )}
      {session?.check_in_latitude != null && session?.check_in_longitude != null && (
        <Marker position={[session.check_in_latitude, session.check_in_longitude]} icon={checkInIcon}>
          <Popup>
            <div className="lt-popup">
              <strong>Check-in point</strong>
              <small>{formatDateTime(session.check_in_at)} IST</small>
              {session.check_in_accuracy_meters != null && <small>Accuracy ±{Math.round(session.check_in_accuracy_meters)} m</small>}
            </div>
          </Popup>
        </Marker>
      )}
      {points.map((pt, idx) => (
        <CircleMarker
          key={pt.id || idx}
          center={[pt.latitude, pt.longitude]}
          radius={4}
          pathOptions={{ color: '#fff', weight: 1.5, fillColor: '#2d5f94', fillOpacity: 0.85 }}
        >
          <Popup>
            <div className="lt-popup">
              <strong>GPS sample #{idx + 1}</strong>
              <small>{formatDateTime(pt.captured_at)} IST</small>
              <small>{pt.latitude.toFixed(5)}, {pt.longitude.toFixed(5)}</small>
              <small>Accuracy ±{Math.round(pt.accuracy_meters)} m</small>
            </div>
          </Popup>
        </CircleMarker>
      ))}
      {stops.map((stop, idx) => (
        <Marker key={`stop-${idx}`} position={[stop.latitude, stop.longitude]} icon={stopIcon}>
          <Popup>
            <div className="lt-popup">
              <strong>Stop ({Math.round(stop.duration_seconds / 60)} min)</strong>
              <small>{formatTimeOnly(stop.started_at)} – {formatTimeOnly(stop.ended_at)} IST</small>
              <small>{stop.sample_count} samples · ±{Math.round(stop.accuracy_meters)} m</small>
            </div>
          </Popup>
        </Marker>
      ))}
      {lastPoint && (
        <Marker position={[lastPoint.latitude, lastPoint.longitude]} icon={lastIcon} zIndexOffset={900}>
          <Popup>
            <div className="lt-popup">
              <strong>Last recorded location</strong>
              <small>{formatDateTime(lastPoint.captured_at)} IST</small>
              <small>Accuracy ±{Math.round(lastPoint.accuracy_meters)} m</small>
            </div>
          </Popup>
        </Marker>
      )}
      {session?.check_out_latitude != null && session?.check_out_longitude != null && (
        <Marker position={[session.check_out_latitude, session.check_out_longitude]} icon={checkOutIcon}>
          <Popup>
            <div className="lt-popup">
              <strong>{session.check_out_source === 'AUTO_CHECKOUT' ? 'Auto check-out' : 'Check-out point'}</strong>
              <small>{formatDateTime(session.check_out_at)} IST</small>
            </div>
          </Popup>
        </Marker>
      )}
      {playbackPoint && (
        <Marker position={[playbackPoint.latitude, playbackPoint.longitude]} icon={playbackIcon} zIndexOffset={1200}>
          <Popup>
            <div className="lt-popup">
              <strong>Playback position</strong>
              <small>{formatDateTime(playbackPoint.captured_at)} IST</small>
              <small>Accuracy ±{Math.round(playbackPoint.accuracy_meters)} m</small>
            </div>
          </Popup>
        </Marker>
      )}
    </>
  )
}

function TimelineView({ events, loading, emptyText, onSelectEvent, activeTimestamp }) {
  if (loading) return <div className="lt-empty">Loading travel timeline…</div>
  if (!events.length) return <div className="lt-empty">{emptyText}</div>
  const badgeLetter = (type) => {
    if (type === 'CHECK_IN') return 'IN'
    if (type === 'GPS_UPDATE') return '•'
    if (type === 'STOP_DETECTED') return 'P'
    if (type === 'GPS_GAP') return '!'
    return 'OUT'
  }
  return (
    <div className="lt-timeline-list">
      {events.map((evt, idx) => {
        const isActive = activeTimestamp && evt.timestamp === activeTimestamp
        const content = (
          <div className="lt-tl-item">
            <div className={`lt-tl-dot lt-tl-dot--${evt.type.toLowerCase()}`}>
              {badgeLetter(evt.type)}
            </div>
            <div className="lt-tl-body">
              <strong>{evt.title}</strong>
              <span>
                {evt.latitude != null && evt.longitude != null
                  ? `${Number(evt.latitude).toFixed(5)}, ${Number(evt.longitude).toFixed(5)}`
                  : 'Coordinates unavailable'}
                {evt.accuracy_meters != null ? ` · ±${Math.round(evt.accuracy_meters)} m` : ''}
              </span>
              {evt.detail && <span>{evt.detail}</span>}
            </div>
            <div className="lt-tl-meta">
              <div>{formatDateTime(evt.timestamp)} IST</div>
              {evt.ended_at && <small>until {formatTimeOnly(evt.ended_at)}</small>}
            </div>
          </div>
        )
        if (!onSelectEvent) return <div key={`${evt.type}-${evt.timestamp}-${idx}`}>{content}</div>
        return (
          <button
            key={`${evt.type}-${evt.timestamp}-${idx}`}
            type="button"
            className={`lt-tl-item-btn${isActive ? ' is-active' : ''}`}
            onClick={() => onSelectEvent(evt)}
          >
            {content}
          </button>
        )
      })}
    </div>
  )
}

export default function LiveTrackingPage() {
  const { admin } = useAuth()
  const todayStr = useMemo(() => istToday(), [])
  const [tab, setTab] = useState('live') // 'live' | 'timeline' | 'history'

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [officeId, setOfficeId] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [selectedId, setSelectedId] = useState(null)
  const [historyState, setHistoryState] = useState({ employeeId: null, session: null, points: [], route_summary: null, timeline: [], pagination: null })
  const [lastRefreshedAt, setLastRefreshedAt] = useState(null)
  const [fitKey, setFitKey] = useState(0)
  const inFlightRef = useRef(false)

  // Single-day historical travel playback state
  const [allEmployees, setAllEmployees] = useState([])
  const [histEmployeeSearch, setHistEmployeeSearch] = useState('')
  const [histEmployeeId, setHistEmployeeId] = useState('')
  const [histDate, setHistDate] = useState(todayStr)
  const [histAvailableDates, setHistAvailableDates] = useState([])
  const [histIncludeOvernight, setHistIncludeOvernight] = useState(true)
  const [histSessions, setHistSessions] = useState([])
  const [histSessionId, setHistSessionId] = useState('')
  const [histPage, setHistPage] = useState(1)
  const [histData, setHistData] = useState(null)
  const [histFetched, setHistFetched] = useState(false)
  const [histLoading, setHistLoading] = useState(false)
  const [histError, setHistError] = useState('')
  const [histFitKey, setHistFitKey] = useState(0)

  // Route playback controls
  const [playbackIdx, setPlaybackIdx] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [playSpeed, setPlaySpeed] = useState(1)

  const fetchLocations = useCallback(async ({ silent = false } = {}) => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    if (silent) setRefreshing(true)
    else setLoading(true)
    try {
      const params = {}
      if (search.trim()) params.search = search.trim()
      if (officeId) params.office_id = officeId
      if (statusFilter) params.status = statusFilter
      const result = await liveTrackingApi.list(params)
      setData(result)
      setError('')
      setLastRefreshedAt(new Date())
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      inFlightRef.current = false
      setLoading(false)
      setRefreshing(false)
    }
  }, [search, officeId, statusFilter])

  useEffect(() => {
    const timer = setTimeout(() => { void fetchLocations({ silent: Boolean(data) }) }, 180)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchLocations])

  useEffect(() => {
    if (!autoRefresh || tab === 'history') return undefined
    const timer = setInterval(() => {
      if (!document.hidden) void fetchLocations({ silent: true })
    }, POLL_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [autoRefresh, tab, fetchLocations])

  useEffect(() => {
    let active = true
    employeesApi.list({ page: 1, limit: 100 })
      .then((res) => { if (active) setAllEmployees(res?.employees || []) })
      .catch(() => {})
    return () => { active = false }
  }, [])

  const employees = useMemo(() => data?.employees || [], [data])
  const offices = useMemo(() => data?.offices || [], [data])
  const summary = data?.summary || { total_checked_in: 0, live: 0, stale: 0, offline: 0, waiting: 0, stopped: 0 }

  const selected = useMemo(
    () => employees.find((item) => String(item.employee_id) === String(selectedId)) || null,
    [employees, selectedId],
  )

  const selectedEmployeeId = selected?.employee_id ?? null
  const selectedCapturedAt = selected?.captured_at ?? null

  useEffect(() => {
    if (!selectedEmployeeId) return undefined
    let active = true
    liveTrackingApi.history(selectedEmployeeId, { limit: 200 })
      .then((result) => {
        if (!active) return
        setHistoryState({
          employeeId: selectedEmployeeId,
          session: result.session || null,
          points: result.points || [],
          route_summary: result.route_summary || null,
          timeline: result.timeline || [],
          pagination: result.pagination || null,
        })
      })
      .catch(() => {
        if (active) setHistoryState({ employeeId: selectedEmployeeId, session: null, points: [], route_summary: null, timeline: [], pagination: null })
      })
    return () => { active = false }
  }, [selectedEmployeeId, selectedCapturedAt])

  // Load dates with existing records for the selected employee (helper chips).
  useEffect(() => {
    if (tab !== 'history' || !histEmployeeId) return undefined
    let active = true
    liveTrackingApi.dates(histEmployeeId, { limit: 30 })
      .then((res) => { if (active) setHistAvailableDates(res?.dates || []) })
      .catch(() => { if (active) setHistAvailableDates([]) })
    return () => { active = false }
  }, [tab, histEmployeeId])

  const loadSingleDaySessionHistory = useCallback(async (employeeId, sessionId, pageNum, dateStr, includeOvernight) => {
    setHistLoading(true)
    setHistError('')
    try {
      const res = await liveTrackingApi.history(employeeId, {
        attendance_record_id: sessionId,
        date: dateStr,
        include_overnight: includeOvernight ? '1' : '0',
        page: pageNum,
        limit: 250,
      })
      setHistData(res)
      setPlaybackIdx(0)
      setPlaying(false)
      setHistFitKey((k) => k + 1)
    } catch (err) {
      setHistData(null)
      setHistError(getApiErrorMessage(err))
    } finally {
      setHistLoading(false)
    }
  }, [])

  const handleViewTravelHistory = useCallback(async (overrideDate) => {
    const targetDate = overrideDate || histDate
    if (!histEmployeeId || !targetDate) {
      setHistError('Select an employee and a date first.')
      return
    }
    setHistLoading(true)
    setHistError('')
    setHistFetched(true)
    setPlaying(false)
    setPlaybackIdx(0)
    try {
      const sessionsRes = await liveTrackingApi.sessions(histEmployeeId, { date: targetDate })
      const sessions = sessionsRes?.sessions || []
      setHistSessions(sessions)
      if (!sessions.length) {
        setHistSessionId('')
        setHistData(null)
        return
      }
      const nextSessionId = String(sessions[0].attendance_record_id)
      setHistSessionId(nextSessionId)
      setHistPage(1)
      await loadSingleDaySessionHistory(histEmployeeId, nextSessionId, 1, targetDate, histIncludeOvernight)
    } catch (err) {
      setHistSessions([])
      setHistSessionId('')
      setHistData(null)
      setHistError(getApiErrorMessage(err))
      setHistLoading(false)
    }
  }, [histEmployeeId, histDate, histIncludeOvernight, loadSingleDaySessionHistory])

  const histPoints = useMemo(() => histData?.points || [], [histData])
  useEffect(() => {
    if (!playing || histPoints.length < 2) return undefined
    const intervalMs = Math.max(100, Math.round(1000 / playSpeed))
    const timer = setInterval(() => {
      setPlaybackIdx((prev) => {
        if (prev >= histPoints.length - 1) {
          setPlaying(false)
          return prev
        }
        return prev + 1
      })
    }, intervalMs)
    return () => clearInterval(timer)
  }, [playing, playSpeed, histPoints.length])

  const handleSelectTimelineEvent = useCallback((evt) => {
    if (!histPoints.length || !evt?.timestamp) return
    const targetMs = Date.parse(evt.timestamp)
    if (!Number.isFinite(targetMs)) return
    let bestIdx = 0
    let bestDiff = Infinity
    for (let i = 0; i < histPoints.length; i += 1) {
      const diff = Math.abs(Date.parse(histPoints[i].captured_at) - targetMs)
      if (diff < bestDiff) {
        bestDiff = diff
        bestIdx = i
      }
    }
    setPlaying(false)
    setPlaybackIdx(bestIdx)
  }, [histPoints])

  const activeRoutePoints = useMemo(
    () => (historyState.employeeId === selectedEmployeeId ? historyState.points : []),
    [historyState, selectedEmployeeId],
  )
  const activeRouteStops = useMemo(
    () => (historyState.employeeId === selectedEmployeeId ? (historyState.route_summary?.stops || []) : []),
    [historyState, selectedEmployeeId],
  )
  const activeRouteSummary = historyState.employeeId === selectedEmployeeId ? historyState.route_summary : null
  const activeSession = historyState.employeeId === selectedEmployeeId ? historyState.session : null
  const activeTimeline = historyState.employeeId === selectedEmployeeId ? historyState.timeline : []
  const historyLoading = Boolean(selectedEmployeeId && historyState.employeeId !== selectedEmployeeId)

  const mappableEmployees = useMemo(
    () => employees.filter((item) => item.latitude != null && item.longitude != null),
    [employees],
  )

  const fitPoints = useMemo(() => {
    if (activeRoutePoints.length) return activeRoutePoints.map((p) => [p.latitude, p.longitude])
    const empPoints = mappableEmployees.map((item) => [item.latitude, item.longitude])
    if (empPoints.length) return empPoints
    return offices
      .filter((office) => office.latitude != null && office.longitude != null)
      .map((office) => [office.latitude, office.longitude])
  }, [activeRoutePoints, mappableEmployees, offices])

  const histFitPoints = useMemo(() => {
    if (histPoints.length) return histPoints.map((p) => [p.latitude, p.longitude])
    const s = histData?.session
    if (s?.check_in_latitude != null && s?.check_in_longitude != null) {
      return [[s.check_in_latitude, s.check_in_longitude]]
    }
    return []
  }, [histPoints, histData])

  const histEmployeeChoices = useMemo(() => {
    const q = histEmployeeSearch.trim().toLowerCase()
    return allEmployees.filter((e) => {
      if (officeId && String(e.office_id) !== String(officeId)) return false
      if (!q) return true
      return String(e.full_name || '').toLowerCase().includes(q) || String(e.employee_code || '').toLowerCase().includes(q)
    })
  }, [allEmployees, officeId, histEmployeeSearch])

  const statCards = [
    { key: '', label: 'Checked in', value: summary.total_checked_in, icon: Users, tone: 'total' },
    { key: 'LIVE', label: 'Live now', value: summary.live, icon: Radio, tone: 'live' },
    { key: 'STALE', label: 'Stale', value: summary.stale, icon: Clock3, tone: 'stale' },
    { key: 'OFFLINE', label: 'Offline', value: summary.offline, icon: WifiOff, tone: 'offline' },
    { key: 'WAITING', label: 'Waiting for GPS', value: summary.waiting, icon: MapPin, tone: 'waiting' },
  ]

  const currentPlaybackPoint = histPoints[playbackIdx] || null

  return (
    <main className="lt-page">
      <header className="lt-header">
        <div>
          <span className="lt-eyebrow">Workspace / Live Tracking</span>
          <h1>Live Tracking &amp; Travel History</h1>
          <p>
            {admin?.role === 'SUPER_ADMIN'
              ? 'Real-time positions, travel timelines, and historical route playback across all offices.'
              : 'Real-time positions, travel timelines, and historical route playback for your assigned offices.'}
          </p>
        </div>
        <div className="lt-actions">
          <div className="lt-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'live'} className={tab === 'live' ? 'is-active' : ''} onClick={() => setTab('live')}>
              <MapIcon size={13} /> Live Map
            </button>
            <button type="button" role="tab" aria-selected={tab === 'timeline'} className={tab === 'timeline' ? 'is-active' : ''} onClick={() => setTab('timeline')}>
              <ListChecks size={13} /> Travel Timeline
            </button>
            <button type="button" role="tab" aria-selected={tab === 'history'} className={tab === 'history' ? 'is-active' : ''} onClick={() => setTab('history')}>
              <History size={13} /> Historical Tracking
            </button>
          </div>
          {tab !== 'history' && (
            <>
              <button type="button" className="lt-sync-pill" onClick={() => setAutoRefresh((prev) => !prev)}>
                <span className={`lt-sync-dot${autoRefresh ? '' : ' is-paused'}`} />
                {autoRefresh ? 'Auto-refresh 15s' : 'Paused'}
              </button>
              <button type="button" className="lt-btn" onClick={() => setFitKey((prev) => prev + 1)} disabled={!fitPoints.length}>
                <Crosshair size={14} /> Fit route
              </button>
              <button type="button" className="lt-btn lt-btn--primary" onClick={() => void fetchLocations({ silent: true })} disabled={loading || refreshing}>
                <RefreshCw size={14} /> {refreshing ? 'Refreshing…' : 'Refresh'}
              </button>
            </>
          )}
        </div>
      </header>

      {error && (
        <div className="lt-error" role="alert">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      <section className="lt-summary-grid" aria-label="Tracking status summary">
        {statCards.map(({ key, label, value, icon: Icon, tone }) => (
          <button
            key={label}
            type="button"
            className={`lt-stat${statusFilter === key && key !== '' ? ' is-active' : ''}`}
            onClick={() => setStatusFilter((prev) => (prev === key ? '' : key))}
          >
            <span className={`lt-stat-icon lt-stat-icon--${tone}`}><Icon size={17} /></span>
            <div>
              <strong>{loading && !data ? '…' : value}</strong>
              <span>{label}</span>
            </div>
          </button>
        ))}
      </section>

      {tab === 'history' ? (
        <>
          <div className="lt-history-bar">
            <div className="lt-field">
              <label>Office</label>
              <select value={officeId} onChange={(e) => { setOfficeId(e.target.value); setHistEmployeeId(''); setHistAvailableDates([]); setHistSessions([]); setHistSessionId(''); setHistData(null); setHistFetched(false) }}>
                <option value="">All authorized</option>
                {offices.map((o) => <option key={o.id} value={o.id}>{o.office_name}</option>)}
              </select>
            </div>
            <div className="lt-field" style={{ minWidth: 165 }}>
              <label>Search Employee</label>
              <input value={histEmployeeSearch} onChange={(e) => setHistEmployeeSearch(e.target.value)} placeholder="Name or ID…" />
            </div>
            <div className="lt-field" style={{ minWidth: 210 }}>
              <label>Employee</label>
              <select value={histEmployeeId} onChange={(e) => { setHistEmployeeId(e.target.value); setHistSessions([]); setHistSessionId(''); setHistData(null); setHistFetched(false); setHistError('') }}>
                <option value="">Select employee…</option>
                {histEmployeeChoices.map((e) => (
                  <option key={e.id} value={e.id}>{e.full_name} ({e.employee_code})</option>
                ))}
              </select>
            </div>
            <div className="lt-field">
              <label>Date (IST)</label>
              <input type="date" value={histDate} max={todayStr} onChange={(e) => { setHistDate(e.target.value); setHistFetched(false) }} />
            </div>
            <button
              type="button"
              className="lt-btn lt-btn--primary"
              disabled={!histEmployeeId || !histDate || histLoading}
              onClick={() => void handleViewTravelHistory()}
            >
              <History size={14} /> {histLoading ? 'Loading…' : 'View Travel History'}
            </button>
            {histSessions.length > 1 && (
              <div className="lt-field" style={{ minWidth: 220 }}>
                <label>Attendance session</label>
                <select
                  value={histSessionId}
                  onChange={(e) => {
                    const nextSid = e.target.value
                    setHistSessionId(nextSid)
                    setHistPage(1)
                    void loadSingleDaySessionHistory(histEmployeeId, nextSid, 1, histDate, histIncludeOvernight)
                  }}
                >
                  {histSessions.map((s) => (
                    <option key={s.attendance_record_id} value={s.attendance_record_id}>
                      #{s.attendance_record_id} · {s.shift_name || 'Shift'} ({s.gps_point_count} pts){s.is_active ? ' · Active' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#4f6459', paddingBottom: 7, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={histIncludeOvernight}
                onChange={(e) => {
                  const checked = e.target.checked
                  setHistIncludeOvernight(checked)
                  if (histEmployeeId && histSessionId && histFetched) {
                    void loadSingleDaySessionHistory(histEmployeeId, histSessionId, 1, histDate, checked)
                  }
                }}
              />
              Include overnight shift continuation
            </label>
            <button type="button" className="lt-btn" onClick={() => setHistFitKey((k) => k + 1)} disabled={!histFitPoints.length}>
              <Crosshair size={14} /> Fit route
            </button>
          </div>

          {histAvailableDates.length > 0 && (
            <div className="lt-date-chips">
              <span style={{ fontSize: 10.5, fontWeight: 700, color: '#5d7066' }}>Dates with records:</span>
              {histAvailableDates.slice(0, 14).map((d) => (
                <button
                  key={d.date}
                  type="button"
                  className={`lt-date-chip${histDate === d.date ? ' is-active' : ''}`}
                  onClick={() => {
                    setHistDate(d.date)
                    void handleViewTravelHistory(d.date)
                  }}
                >
                  {d.date} ({d.gps_point_count} pts)
                </button>
              ))}
            </div>
          )}

          {histError && (
            <div className="lt-error" role="alert"><AlertTriangle size={16} /><span>{histError}</span></div>
          )}

          {!histFetched ? (
            <div className="lt-detail-card lt-empty">
              <History size={24} color="#2d7a63" />
              <span>Select an employee and a date, then click <strong>View Travel History</strong> to load and replay that day’s recorded journey.</span>
            </div>
          ) : !histLoading && !histSessions.length ? (
            <div className="lt-detail-card lt-empty">
              <MapPin size={22} color="#8ba397" />
              <strong>No attendance or GPS history on {histDate}</strong>
              <span>Choose another date from the chips above (only dates with recorded sessions are shown).</span>
            </div>
          ) : (
            <div className="lt-workspace" style={{ gridTemplateColumns: 'minmax(0, 1.35fr) minmax(300px, 0.85fr)' }}>
              <div className="lt-map-column">
                <div className="lt-map-card">
                  <div className="lt-map-toolbar">
                    <div className="lt-legend">
                      <span><i style={{ background: '#1e7f4e' }} /> Check-in</span>
                      <span><i style={{ background: '#2d5f94' }} /> GPS sample</span>
                      <span><i style={{ background: '#d08214' }} /> Stop (≥5m)</span>
                      <span><i style={{ background: '#0f4c5c' }} /> Last point</span>
                      <span><i style={{ background: '#a13e36' }} /> Check-out</span>
                    </div>
                    <span>
                      {histData?.route_summary
                        ? `${histData.route_summary.total_distance_km} km · Duration ${formatDurationSeconds(histData.route_summary.journey_duration_seconds)} · ${histData.pagination?.total || 0} pts`
                        : histLoading ? 'Loading…' : 'No GPS points'}
                    </span>
                  </div>
                  <MapContainer className="lt-map" center={DEFAULT_CENTER} zoom={5} scrollWheelZoom>
                    <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                    <MapViewportController selected={null} fitPoints={histFitPoints} fitKey={histFitKey} />
                    <RouteOverlay
                      session={histData?.session || null}
                      points={histPoints}
                      stops={histData?.route_summary?.stops || []}
                      lastPoint={histData?.route_summary?.last_point || null}
                      playbackPoint={currentPlaybackPoint}
                    />
                  </MapContainer>
                  {histPoints.length > 0 && (
                    <div className="lt-playback">
                      <button type="button" className="lt-btn" aria-label="Restart playback" onClick={() => { setPlaying(false); setPlaybackIdx(0) }}>
                        <RotateCcw size={13} />
                      </button>
                      <button type="button" className="lt-btn" aria-label="Previous point" onClick={() => { setPlaying(false); setPlaybackIdx((i) => Math.max(0, i - 1)) }}>
                        <SkipBack size={13} />
                      </button>
                      <button type="button" className="lt-btn lt-btn--primary" onClick={() => {
                        if (playbackIdx >= histPoints.length - 1) setPlaybackIdx(0)
                        setPlaying((p) => !p)
                      }}>
                        {playing ? <Pause size={13} /> : <Play size={13} />} {playing ? 'Pause' : playbackIdx > 0 && playbackIdx < histPoints.length - 1 ? 'Resume' : 'Play'}
                      </button>
                      <button type="button" className="lt-btn" aria-label="Next point" onClick={() => { setPlaying(false); setPlaybackIdx((i) => Math.min(histPoints.length - 1, i + 1)) }}>
                        <SkipForward size={13} />
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, histPoints.length - 1)}
                        value={playbackIdx}
                        onChange={(e) => { setPlaying(false); setPlaybackIdx(Number(e.target.value)) }}
                        aria-label="Route playback timeline slider"
                      />
                      <select aria-label="Playback speed" value={playSpeed} onChange={(e) => setPlaySpeed(Number(e.target.value))} style={{ height: 32, borderRadius: 7, border: '1px solid #d5e0d9', padding: '0 6px' }}>
                        <option value={1}>1×</option>
                        <option value={2}>2×</option>
                        <option value={5}>5×</option>
                        <option value={10}>10×</option>
                      </select>
                      <span className="lt-playback-meta">
                        {currentPlaybackPoint ? `${playbackIdx + 1}/${histPoints.length} · ${formatTimeOnly(currentPlaybackPoint.captured_at)} IST` : '—'}
                      </span>
                    </div>
                  )}
                  <div className="lt-route-note">
                    {histData?.route_summary?.spans_next_day ? 'Overnight shift: recorded samples cross midnight (Asia/Kolkata). ' : ''}
                    Straight-line polyline connects recorded GPS samples chronologically. It does not represent snapped road navigation. Live polling is paused in Historical mode.
                  </div>
                </div>
                {histData?.pagination && histData.pagination.total_pages > 1 && (
                  <div className="lt-detail-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 12, color: '#5b6e64' }}>Page {histData.pagination.page} of {histData.pagination.total_pages} ({histData.pagination.total} GPS samples)</span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" className="lt-btn" disabled={histPage <= 1 || histLoading} onClick={() => { const p = histPage - 1; setHistPage(p); void loadSingleDaySessionHistory(histEmployeeId, histSessionId, p, histDate, histIncludeOvernight) }}>Previous</button>
                      <button type="button" className="lt-btn" disabled={histPage >= histData.pagination.total_pages || histLoading} onClick={() => { const p = histPage + 1; setHistPage(p); void loadSingleDaySessionHistory(histEmployeeId, histSessionId, p, histDate, histIncludeOvernight) }}>Next</button>
                    </div>
                  </div>
                )}
              </div>
              <div className="lt-detail-card" style={{ maxHeight: 620, overflowY: 'auto' }}>
                <h2 style={{ margin: '0 0 8px', fontSize: 15, color: '#1f3329' }}>Session Timeline</h2>
                <TimelineView
                  events={histData?.timeline || []}
                  loading={histLoading}
                  activeTimestamp={currentPlaybackPoint?.captured_at || null}
                  onSelectEvent={handleSelectTimelineEvent}
                  emptyText="No GPS or attendance events recorded for this session."
                />
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="lt-workspace">
          <div className="lt-map-column">
            {tab === 'live' ? (
              <div className="lt-map-card">
                <div className="lt-map-toolbar">
                  <div className="lt-legend">
                    <span><i style={{ background: STATUS_META.LIVE.color }} /> Live</span>
                    <span><i style={{ background: STATUS_META.STALE.color }} /> Stale</span>
                    <span><i style={{ background: STATUS_META.OFFLINE.color }} /> Offline</span>
                    <span><i style={{ background: '#1e7f4e' }} /> Check-in</span>
                    <span><i style={{ background: '#d08214' }} /> Stop</span>
                    <span><i style={{ background: '#2b755d', borderRadius: 2 }} /> Office geofence</span>
                  </div>
                  <span>{lastRefreshedAt ? `Updated ${lastRefreshedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : 'Loading…'}</span>
                </div>

                <MapContainer className="lt-map" center={DEFAULT_CENTER} zoom={5} scrollWheelZoom zoomControl attributionControl>
                  <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                  <MapViewportController selected={selected} fitPoints={fitPoints} fitKey={fitKey} />

                  {offices.filter((office) => office.latitude != null && office.longitude != null).map((office) => (
                    <Circle
                      key={`circle-${office.id}`}
                      center={[office.latitude, office.longitude]}
                      radius={office.geofence_radius_m || 25}
                      pathOptions={{ color: '#2d7a63', weight: 1.5, fillColor: '#4fa888', fillOpacity: 0.12 }}
                    >
                      <Popup><div className="lt-popup"><strong>{office.office_name}</strong><small>{office.office_code} · {office.geofence_radius_m} m radius</small></div></Popup>
                    </Circle>
                  ))}

                  {offices.filter((office) => office.latitude != null && office.longitude != null).map((office) => (
                    <Marker key={`office-${office.id}`} position={[office.latitude, office.longitude]} icon={officePinIcon}>
                      <Popup><div className="lt-popup"><strong>{office.office_name}</strong><small>Assigned office boundary</small></div></Popup>
                    </Marker>
                  ))}

                  <RouteOverlay session={activeSession} points={activeRoutePoints} stops={activeRouteStops} playbackPoint={null} />

                  {mappableEmployees.map((emp) => {
                    const isSelected = String(emp.employee_id) === String(selectedId)
                    const meta = STATUS_META[emp.tracking_status] || STATUS_META.OFFLINE
                    return (
                      <Marker
                        key={emp.employee_id}
                        position={[emp.latitude, emp.longitude]}
                        icon={createEmployeeIcon(emp, isSelected)}
                        zIndexOffset={isSelected ? 1000 : 100}
                        eventHandlers={{ click: () => setSelectedId(emp.employee_id) }}
                      >
                        <Popup>
                          <div className="lt-popup">
                            <strong>{emp.full_name}</strong>
                            <small>{emp.employee_code} · {emp.office_name}</small>
                            <small>{meta.label} · {formatRelativeAge(emp.age_seconds)}</small>
                            <small>Accuracy ±{Math.round(emp.accuracy_meters)} m</small>
                          </div>
                        </Popup>
                      </Marker>
                    )
                  })}
                </MapContainer>
                <div className="lt-route-note">
                  Straight-line route between chronological GPS samples is not a road-snapped route. Old GPS samples are labeled Stale/Offline, never Live.
                </div>
              </div>
            ) : (
              <div className="lt-detail-card">
                <h2 style={{ margin: '0 0 8px', fontSize: 16, color: '#1f3329' }}>
                  {selected ? `Travel Timeline — ${selected.full_name}` : 'Travel Timeline'}
                </h2>
                <TimelineView
                  events={activeTimeline}
                  loading={historyLoading}
                  emptyText={selected ? 'No timeline events recorded for the current attendance session.' : 'Select an employee from the list to inspect their chronological travel timeline.'}
                />
              </div>
            )}

            {selected ? (
              <section className="lt-detail-card" aria-label="Selected employee tracking details">
                <div className="lt-detail-head">
                  <div className="lt-detail-identity">
                    <div className="lt-avatar">{getInitials(selected.full_name)}</div>
                    <div>
                      <h2>{selected.full_name}</h2>
                      <p>
                        {selected.employee_code}
                        {selected.designation ? ` · ${selected.designation}` : ''}
                        {selected.department ? ` · ${selected.department}` : ''}
                      </p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <button type="button" className="lt-btn" onClick={() => { setHistEmployeeId(String(selected.employee_id)); setTab('history') }}>
                      <History size={13} /> History
                    </button>
                    <span className={`lt-badge lt-badge--${STATUS_META[selected.tracking_status]?.cls || 'offline'}`}>
                      <i />{STATUS_META[selected.tracking_status]?.label || selected.tracking_status}
                    </span>
                  </div>
                </div>

                <div className="lt-detail-grid">
                  <div className="lt-detail-cell"><label>Assigned Office</label><strong>{selected.office_name}</strong></div>
                  <div className="lt-detail-cell"><label>Shift / Session</label><strong>{selected.shift_name || 'Unscheduled'} {selected.attendance_record_id ? `(#${selected.attendance_record_id})` : ''}</strong></div>
                  <div className="lt-detail-cell"><label>Check-In Time</label><strong>{selected.check_in_at ? `${formatDateTime(selected.check_in_at)} IST` : 'Checked out'}</strong></div>
                  <div className="lt-detail-cell"><label>Working Duration</label><strong>{selected.is_checked_in ? formatDurationMinutes(selected.working_minutes) : '—'}</strong></div>
                  <div className="lt-detail-cell"><label>Latest GPS</label><strong>{selected.latitude != null && selected.longitude != null ? `${selected.latitude.toFixed(5)}, ${selected.longitude.toFixed(5)}` : 'Awaiting GPS fix'}</strong></div>
                  <div className="lt-detail-cell"><label>Last Update</label><strong>{selected.captured_at ? `${formatRelativeAge(selected.age_seconds)} (${formatTimeOnly(selected.captured_at)})` : 'No update yet'}</strong></div>
                  <div className="lt-detail-cell"><label>GPS Accuracy</label><strong>{selected.accuracy_meters != null ? `±${Math.round(selected.accuracy_meters)} m` : '—'}</strong></div>
                  <div className="lt-detail-cell"><label>Recorded Distance</label><strong>{activeRouteSummary ? `${activeRouteSummary.total_distance_km} km (${activeRouteSummary.point_count} pts)` : '—'}</strong></div>
                </div>
              </section>
            ) : (
              <section className="lt-detail-card">
                <div className="lt-empty" style={{ padding: '18px 12px' }}>
                  <MapPin size={20} color="#2d7a63" />
                  <span>Select an employee from the map or list to inspect their location, route, stops, distance, and timeline.</span>
                </div>
              </section>
            )}
          </div>

          <aside className="lt-sidebar" aria-label="Tracked employees list">
            <div className="lt-sidebar-head">
              <div className="lt-sidebar-title">
                <h2>Employees</h2>
                <span>{employees.length} shown</span>
              </div>
              <label className="lt-search">
                <Search size={14} />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or employee ID" />
              </label>
              <div className="lt-filter-row">
                <select aria-label="Filter by office" value={officeId} onChange={(event) => setOfficeId(event.target.value)}>
                  <option value="">All offices</option>
                  {offices.map((office) => <option key={office.id} value={office.id}>{office.office_name}</option>)}
                </select>
                <select aria-label="Filter by tracking status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                  <option value="">All statuses</option>
                  <option value="LIVE">Live</option>
                  <option value="STALE">Stale</option>
                  <option value="OFFLINE">Offline</option>
                  <option value="WAITING">Waiting for GPS</option>
                  <option value="STOPPED">Checked out</option>
                </select>
              </div>
            </div>

            <div className="lt-list">
              {loading && !data ? (
                <div className="lt-empty">Loading live locations…</div>
              ) : !employees.length ? (
                <div className="lt-empty">
                  <Users size={22} color="#8ba397" />
                  <strong>No employees found</strong>
                  <span>Employees appear here once they check in or match your current filters.</span>
                </div>
              ) : employees.map((emp) => {
                const meta = STATUS_META[emp.tracking_status] || STATUS_META.OFFLINE
                const isSelected = String(emp.employee_id) === String(selectedId)
                return (
                  <button
                    key={emp.employee_id}
                    type="button"
                    className={`lt-emp-item${isSelected ? ' is-selected' : ''}`}
                    onClick={() => setSelectedId(emp.employee_id)}
                  >
                    <div className="lt-emp-top">
                      <div>
                        <span className="lt-emp-name">{emp.full_name}</span>
                        <span className="lt-emp-code">{emp.employee_code} · {emp.office_name}</span>
                      </div>
                      <span className={`lt-badge lt-badge--${meta.cls}`}><i />{meta.label}</span>
                    </div>
                    <div className="lt-emp-meta">
                      <span><Clock3 size={11} /> {formatRelativeAge(emp.age_seconds)}</span>
                      <span><MapPin size={11} />{emp.accuracy_meters != null ? `±${Math.round(emp.accuracy_meters)} m` : 'No fix'}</span>
                    </div>
                  </button>
                )
              })}
            </div>
          </aside>
        </div>
      )}

      <div className="lt-privacy-note">
        <ShieldCheck size={15} color="#2d7a63" />
        <span>
          Privacy notice: SmartFace records employee location only during an active checked-in attendance session. Tracking stops immediately on manual or automatic check-out, and access is restricted by role and assigned office permissions.
        </span>
      </div>
    </main>
  )
}
