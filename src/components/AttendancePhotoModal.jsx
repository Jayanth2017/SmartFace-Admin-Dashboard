import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Camera,
  CameraOff,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react'
import { attendanceApi } from '../services/api'

function formatIstDateTime(value) {
  if (!value) return '—'
  const dt = new Date(value)
  if (!Number.isFinite(dt.getTime())) return String(value)
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'Asia/Kolkata',
  })
}

function formatCoordinates(latitude, longitude) {
  if (latitude == null || longitude == null || latitude === '' || longitude === '') {
    return null
  }
  const lat = Number(latitude)
  const lng = Number(longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`
}

async function parseBlobError(error) {
  const status = error?.response?.status ?? null
  const data = error?.response?.data
  let code = data?.code || ''
  let message = ''

  if (data instanceof Blob) {
    try {
      const text = await data.text()
      const parsed = JSON.parse(text)
      code = parsed?.code || code
      message = parsed?.message || ''
    } catch {
      // Ignore non-JSON blob error bodies and fall back to status messages below.
    }
  } else if (data && typeof data === 'object') {
    message = data.message || ''
  }

  if (!message) {
    if (status === 404) message = 'No attendance photo was found for this record.'
    else if (status === 403) message = 'You do not have permission to view this attendance photo.'
    else if (status === 503) message = 'Attendance photos are temporarily unavailable.'
    else if (error?.code === 'ECONNABORTED') message = 'Loading the photo took too long. Please try again.'
    else if (!error?.response) message = 'Unable to reach the SmartFace backend. Check your connection and retry.'
    else message = 'Could not load this attendance photo. Please try again.'
  }

  const isMissing = status === 404 || code === 'PHOTO_NOT_FOUND' || code === 'ATTENDANCE_RECORD_NOT_FOUND'
  return { status, code, message, isMissing }
}

export function AttendancePhotoModal({ target, onClose, onSelectPhoto }) {
  const [reloadTick, setReloadTick] = useState(0)
  const [photoState, setPhotoState] = useState({
    key: '',
    url: '',
    errorState: null,
  })

  const recordId = target?.recordId ?? null
  const photoType = target?.photoType === 'CHECK_OUT' ? 'CHECK_OUT' : 'CHECK_IN'
  const requestKey = recordId ? `${recordId}:${photoType}:${reloadTick}` : ''
  const typeLabel = photoType === 'CHECK_OUT' ? 'Check-out Photo' : 'Check-in Photo'
  const coords = formatCoordinates(target?.latitude, target?.longitude)
  const hasAccuracy = target?.accuracyMeters != null && Number.isFinite(Number(target.accuracyMeters))
  const hasDistance = target?.distanceMeters != null && Number.isFinite(Number(target.distanceMeters))
  const availablePhotos = Array.isArray(target?.availablePhotos) ? target.availablePhotos : []

  const loading = Boolean(recordId) && photoState.key !== requestKey
  const errorState = !recordId
    ? { isMissing: true, message: 'No attendance photo record is linked to this entry.' }
    : photoState.key === requestKey
      ? photoState.errorState
      : null
  const imageUrl = recordId && photoState.key === requestKey ? photoState.url : ''

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  useEffect(() => {
    if (!recordId) return undefined

    let active = true
    let createdObjectUrl = ''
    const controller = new AbortController()
    const key = `${recordId}:${photoType}:${reloadTick}`

    attendanceApi
      .photo(recordId, photoType, { signal: controller.signal })
      .then((blob) => {
        if (!active) return
        if (!(blob instanceof Blob) || blob.size === 0) {
          setPhotoState({
            key,
            url: '',
            errorState: {
              isMissing: true,
              message: 'The attendance photo file is empty or missing.',
            },
          })
          return
        }
        if (blob.type && !blob.type.startsWith('image/') && blob.type !== 'application/octet-stream') {
          setPhotoState({
            key,
            url: '',
            errorState: {
              isMissing: false,
              message: 'The server returned an unexpected response instead of an image.',
            },
          })
          return
        }
        createdObjectUrl = URL.createObjectURL(blob)
        setPhotoState({
          key,
          url: createdObjectUrl,
          errorState: null,
        })
      })
      .catch(async (error) => {
        if (!active) return
        if (error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError' || error?.name === 'AbortError') {
          return
        }
        const parsed = await parseBlobError(error)
        if (!active) return
        setPhotoState({
          key,
          url: '',
          errorState: parsed,
        })
      })

    return () => {
      active = false
      controller.abort()
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl)
      }
    }
  }, [recordId, photoType, reloadTick])

  if (!target) return null

  return (
    <div
      className="att-modal-backdrop att-photo-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="att-modal att-photo-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="att-photo-modal-title"
      >
        <div className="att-modal-head">
          <div>
            <span className="att-eyebrow">Verified Attendance Capture</span>
            <h3 id="att-photo-modal-title">{typeLabel}</h3>
            <p>
              Fetched securely for authorized administrators only.
            </p>
          </div>
          <button
            type="button"
            className="att-modal-close"
            onClick={onClose}
            aria-label="Close photo modal"
          >
            <X size={16} />
          </button>
        </div>

        {availablePhotos.length > 1 && onSelectPhoto && (
          <div className="att-photo-switcher" role="tablist" aria-label="Switch attendance photo">
            {availablePhotos.map((item) => {
              const active = item.photoType === photoType && String(item.recordId) === String(recordId)
              return (
                <button
                  key={`${item.photoType}-${item.recordId}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`att-photo-switch-btn${active ? ' is-active' : ''}`}
                  onClick={() => onSelectPhoto(item)}
                >
                  <Camera size={13} />
                  {item.photoType === 'CHECK_OUT' ? 'Check-out Photo' : 'Check-in Photo'}
                </button>
              )
            })}
          </div>
        )}

        <div className="att-photo-stage">
          {loading ? (
            <div className="att-photo-state">
              <Loader2 size={28} className="att-spin" />
              <strong>Loading photo…</strong>
              <span>Retrieving authenticated JPEG capture from SmartFace.</span>
            </div>
          ) : errorState?.isMissing ? (
            <div className="att-photo-state att-photo-state--missing">
              <CameraOff size={28} />
              <strong>Photo unavailable</strong>
              <span>{errorState.message}</span>
            </div>
          ) : errorState ? (
            <div className="att-photo-state att-photo-state--error" role="alert">
              <AlertTriangle size={28} />
              <strong>Unable to load photo</strong>
              <span>{errorState.message}</span>
              <button
                type="button"
                className="att-btn"
                onClick={() => setReloadTick((n) => n + 1)}
              >
                <RefreshCw size={13} /> Retry
              </button>
            </div>
          ) : imageUrl ? (
            <img
              src={imageUrl}
              alt={`${typeLabel} for ${target.employeeName || 'employee'} (${target.employeeCode || '—'})`}
              className="att-photo-image"
            />
          ) : null}
        </div>

        <div className="att-modal-summary att-photo-meta">
          <div>
            <span>Employee Name</span>
            <strong>{target.employeeName || '—'}</strong>
          </div>
          <div>
            <span>Employee ID</span>
            <strong>{target.employeeCode || '—'}</strong>
          </div>
          <div>
            <span>Office</span>
            <strong>{target.officeName || 'Not assigned'}</strong>
          </div>
          <div>
            <span>Attendance Date</span>
            <strong>{target.attendanceDate || '—'}</strong>
          </div>
          <div>
            <span>{photoType === 'CHECK_OUT' ? 'Check-out Time (IST)' : 'Check-in Time (IST)'}</span>
            <strong>{formatIstDateTime(target.timestamp)}</strong>
          </div>
          <div>
            <span>GPS Coordinates</span>
            <strong className="att-photo-coords">
              {coords ? (
                <>
                  <MapPin size={13} aria-hidden="true" />
                  {coords}
                  {hasAccuracy ? ` (±${Math.round(Number(target.accuracyMeters) * 10) / 10} m)` : ''}
                </>
              ) : (
                'Unavailable'
              )}
            </strong>
            {hasDistance && (
              <small className="att-photo-distance">
                {Math.round(Number(target.distanceMeters) * 10) / 10} m from office pin
              </small>
            )}
          </div>
        </div>

        <div className="att-modal-actions att-photo-footer">
          <span className="att-photo-security-note">
            <ShieldCheck size={14} aria-hidden="true" />
            Private authenticated view · EXIF stripped server-side
          </span>
          <button type="button" className="att-btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
