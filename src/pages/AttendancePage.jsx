import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowUpDown,
  CalendarRange,
  Camera,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  Search,
  Settings2,
  Users,
} from 'lucide-react'
import {
  attendanceApi,
  employeesApi,
  getApiErrorMessage,
  officesApi,
  shiftsApi,
} from '../services/api'
import {
  AttendanceCorrectionModal,
  AttendanceRowActions,
} from '../components/AttendanceCorrectionModal'
import { AttendancePhotoModal } from '../components/AttendancePhotoModal'
import './AttendancePage.css'

const istToday = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10)
const monthStart = (d) => `${d.slice(0, 7)}-01`
const formatDateTime = (value) => {
  if (!value) return '—'
  const dt = new Date(value)
  if (!Number.isFinite(dt.getTime())) return String(value)
  return dt.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata',
  })
}
const formatTimeOnly = (value) => {
  if (!value) return '—'
  const dt = new Date(value)
  if (!Number.isFinite(dt.getTime())) return String(value)
  return dt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
}
const formatStatusLabel = (status) => String(status || '').replaceAll('_', ' ')

function formatVerificationLabel(row) {
  const source = String(row?.attendance_source || '').toUpperCase()
  if (source === 'AUTO_CHECKOUT') return 'Automatic'
  if (source === 'ADMIN_CHECKOUT') return 'Admin checkout'
  if (source === 'PHOTO_CHECKIN' || source === 'PHOTO_CHECKOUT') return 'GPS + Photo'
  if (row?.has_check_in_photo || row?.has_check_out_photo) return 'GPS + Photo'
  if (source === 'FACE_VERIFIED') return 'Legacy record'
  return 'Recorded'
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function AttendancePage() {
  const todayStr = useMemo(() => istToday(), [])
  const [tab, setTab] = useState('reports') // 'daily' | 'reports' | 'policy'

  // Shared metadata
  const [offices, setOffices] = useState([])
  const [employeeOptions, setEmployeeOptions] = useState([])
  const [shifts, setShifts] = useState([])

  // Daily tab state
  const [dailyDate, setDailyDate] = useState(todayStr)
  const [dailySummary, setDailySummary] = useState(null)
  const [dailyRecords, setDailyRecords] = useState([])
  const [dailyLoading, setDailyLoading] = useState(false)
  const [dailyError, setDailyError] = useState('')

  // Report filters
  const [reportMode, setReportMode] = useState('all') // 'all' | 'individual'
  const [startDate, setStartDate] = useState(() => monthStart(todayStr))
  const [endDate, setEndDate] = useState(todayStr)
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('')
  const [officeId, setOfficeId] = useState('')
  const [department, setDepartment] = useState('')
  const [designation, setDesignation] = useState('')
  const [shiftId, setShiftId] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState('full_name')
  const [sortDir, setSortDir] = useState('asc')
  const [page, setPage] = useState(1)

  const [allReport, setAllReport] = useState(null)
  const [individualReport, setIndividualReport] = useState(null)
  const [reportLoading, setReportLoading] = useState(false)
  const [reportError, setReportError] = useState('')
  const [exportBusy, setExportBusy] = useState('')

  // Policy tab state
  const [policyOfficeId, setPolicyOfficeId] = useState('')
  const [earlyMinutes, setEarlyMinutes] = useState('120')
  const [graceMinutes, setGraceMinutes] = useState('30')
  const [policySource, setPolicySource] = useState('DEFAULT')
  const [policySaving, setPolicySaving] = useState(false)
  const [policyMsg, setPolicyMsg] = useState('')
  const [policyError, setPolicyError] = useState('')

  // Manual correction modal state
  const [correctionModal, setCorrectionModal] = useState(null)
  const [photoModal, setPhotoModal] = useState(null)
  const [actionNotice, setActionNotice] = useState('')

  useEffect(() => {
    let active = true
    Promise.allSettled([
      officesApi.list(),
      employeesApi.list({ page: 1, limit: 100 }),
      shiftsApi.list({}),
    ]).then(([offRes, empRes, shRes]) => {
      if (!active) return
      if (offRes.status === 'fulfilled') {
        const list = offRes.value || []
        setOffices(list)
        if (list[0]) setPolicyOfficeId((prev) => prev || String(list[0].id))
      }
      if (empRes.status === 'fulfilled') {
        setEmployeeOptions(empRes.value?.employees || [])
      }
      if (shRes.status === 'fulfilled') {
        setShifts(shRes.value || [])
      }
    })
    return () => { active = false }
  }, [])

  const loadDaily = useCallback(async () => {
    setDailyLoading(true)
    setDailyError('')
    try {
      const [sum, list] = await Promise.all([
        attendanceApi.summary({ date: dailyDate }),
        attendanceApi.list({ date: dailyDate, limit: 200 }),
      ])
      setDailySummary(sum)
      setDailyRecords(list.records || [])
    } catch (reason) {
      setDailyError(getApiErrorMessage(reason))
    } finally {
      setDailyLoading(false)
    }
  }, [dailyDate])

  useEffect(() => {
    if (tab !== 'daily') return undefined
    let active = true
    Promise.all([
      attendanceApi.summary({ date: dailyDate }),
      attendanceApi.list({ date: dailyDate, limit: 200 }),
    ])
      .then(([sum, list]) => {
        if (!active) return
        setDailySummary(sum)
        setDailyRecords(list.records || [])
        setDailyError('')
      })
      .catch((reason) => { if (active) setDailyError(getApiErrorMessage(reason)) })
      .finally(() => { if (active) setDailyLoading(false) })
    return () => { active = false }
  }, [tab, dailyDate])

  const loadReport = useCallback(async () => {
    setReportLoading(true)
    setReportError('')
    try {
      if (reportMode === 'individual') {
        if (!selectedEmployeeId) {
          setIndividualReport(null)
          setReportLoading(false)
          return
        }
        const data = await attendanceApi.employeeReport(selectedEmployeeId, {
          start_date: startDate,
          end_date: endDate,
          ...(shiftId ? { shift_id: shiftId } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
        })
        setIndividualReport(data)
      } else {
        const data = await attendanceApi.employeesReport({
          start_date: startDate,
          end_date: endDate,
          ...(officeId ? { office_id: officeId } : {}),
          ...(department ? { department } : {}),
          ...(designation ? { designation } : {}),
          ...(shiftId ? { shift_id: shiftId } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
          page,
          limit: 25,
          sort_by: sortBy,
          sort_dir: sortDir,
        })
        setAllReport(data)
      }
    } catch (reason) {
      setReportError(getApiErrorMessage(reason))
    } finally {
      setReportLoading(false)
    }
  }, [reportMode, selectedEmployeeId, startDate, endDate, officeId, department, designation, shiftId, statusFilter, search, page, sortBy, sortDir])

  useEffect(() => {
    if (tab !== 'reports') return undefined
    let active = true
    const run = reportMode === 'individual'
      ? (selectedEmployeeId
        ? attendanceApi.employeeReport(selectedEmployeeId, {
          start_date: startDate,
          end_date: endDate,
          ...(shiftId ? { shift_id: shiftId } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
        })
        : Promise.resolve(null))
      : attendanceApi.employeesReport({
        start_date: startDate,
        end_date: endDate,
        ...(officeId ? { office_id: officeId } : {}),
        ...(department ? { department } : {}),
        ...(designation ? { designation } : {}),
        ...(shiftId ? { shift_id: shiftId } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
        page,
        limit: 25,
        sort_by: sortBy,
        sort_dir: sortDir,
      })

    run
      .then((data) => {
        if (!active) return
        if (reportMode === 'individual') setIndividualReport(data)
        else setAllReport(data)
        setReportError('')
      })
      .catch((reason) => { if (active) setReportError(getApiErrorMessage(reason)) })
      .finally(() => { if (active) setReportLoading(false) })
    return () => { active = false }
  }, [tab, reportMode, selectedEmployeeId, startDate, endDate, officeId, department, designation, shiftId, statusFilter, search, page, sortBy, sortDir])

  useEffect(() => {
    if (tab !== 'policy' || !policyOfficeId) return undefined
    let active = true
    attendanceApi.policy(policyOfficeId)
      .then((data) => {
        if (!active) return
        setEarlyMinutes(String(data.early_check_in_minutes ?? 120))
        setGraceMinutes(String(data.grace_minutes ?? 30))
        setPolicySource(data.source || 'DEFAULT')
        setPolicyError('')
      })
      .catch((reason) => { if (active) setPolicyError(getApiErrorMessage(reason)) })
    return () => { active = false }
  }, [tab, policyOfficeId])

  function toggleSort(column) {
    if (sortBy === column) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(column)
      setSortDir('asc')
    }
    setPage(1)
  }

  async function handleExport(format) {
    setExportBusy(format)
    setReportError('')
    try {
      const params = {
        format,
        start_date: startDate,
        end_date: endDate,
        ...(reportMode === 'individual' && selectedEmployeeId ? { employee_id: selectedEmployeeId } : {}),
        ...(officeId ? { office_id: officeId } : {}),
        ...(department ? { department } : {}),
        ...(designation ? { designation } : {}),
        ...(shiftId ? { shift_id: shiftId } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
        sort_by: sortBy,
        sort_dir: sortDir,
      }
      const blob = await attendanceApi.exportReport(params)
      const ext = format === 'excel' ? 'xls' : 'csv'
      const tag = reportMode === 'individual' && individualReport
        ? individualReport.employee.employee_code
        : 'all-employees'
      triggerBlobDownload(blob, `smartface-attendance-${tag}-${startDate}-to-${endDate}.${ext}`)
    } catch (reason) {
      setReportError(getApiErrorMessage(reason))
    } finally {
      setExportBusy('')
    }
  }

  async function savePolicy(event) {
    event.preventDefault()
    if (!policyOfficeId) return
    setPolicySaving(true)
    setPolicyMsg('')
    setPolicyError('')
    try {
      const updated = await attendanceApi.updatePolicy({
        office_id: policyOfficeId,
        early_check_in_minutes: Number(earlyMinutes),
        grace_minutes: Number(graceMinutes),
      })
      setPolicySource(updated.source || 'OFFICE_POLICY')
      setPolicyMsg(`Policy saved for selected office: ${updated.early_check_in_minutes} min early check-in, ${updated.grace_minutes} min grace period.`)
    } catch (reason) {
      setPolicyError(getApiErrorMessage(reason))
    } finally {
      setPolicySaving(false)
    }
  }

  const departmentOptions = allReport?.filters?.departments || []
  const designationOptions = allReport?.filters?.designations || []
  const dailyCheckInPhotoCount = dailyRecords.filter((r) => r.has_check_in_photo).length
  const dailyCheckOutPhotoCount = dailyRecords.filter((r) => r.has_check_out_photo).length

  function openReportPhotoModal(row, employee, photoType) {
    const checkInRecordId = row.check_in_record_id || row.check_out_record_id || null
    const checkOutRecordId = row.check_out_record_id || row.check_in_record_id || null
    const availablePhotos = []
    if (row.has_check_in_photo && checkInRecordId) {
      availablePhotos.push({
        recordId: checkInRecordId,
        photoType: 'CHECK_IN',
        timestamp: row.check_in_at || null,
        latitude: null,
        longitude: null,
        accuracyMeters: null,
        distanceMeters: null,
      })
    }
    if (row.has_check_out_photo && checkOutRecordId) {
      availablePhotos.push({
        recordId: checkOutRecordId,
        photoType: 'CHECK_OUT',
        timestamp: row.check_out_at || null,
        latitude: null,
        longitude: null,
        accuracyMeters: null,
        distanceMeters: null,
      })
    }
    const chosen = availablePhotos.find((p) => p.photoType === photoType) || {
      recordId: photoType === 'CHECK_OUT' ? checkOutRecordId : checkInRecordId,
      photoType,
      timestamp: photoType === 'CHECK_OUT' ? row.check_out_at || null : row.check_in_at || null,
      latitude: null,
      longitude: null,
      accuracyMeters: null,
      distanceMeters: null,
    }
    setPhotoModal({
      ...chosen,
      employeeName: employee.full_name,
      employeeCode: employee.employee_code,
      officeName: row.office_name || employee.office_name || 'Not assigned',
      attendanceDate: row.date,
      availablePhotos,
    })
  }

  function openDailyPhotoModal(row, photoType) {
    const availablePhotos = []
    if (row.has_check_in_photo) {
      availablePhotos.push({
        recordId: row.id,
        photoType: 'CHECK_IN',
        timestamp: row.recorded_at || null,
        latitude: row.latitude ?? null,
        longitude: row.longitude ?? null,
        accuracyMeters: row.location_accuracy_meters ?? null,
        distanceMeters: row.distance_meters ?? null,
      })
    }
    if (row.has_check_out_photo) {
      availablePhotos.push({
        recordId: row.id,
        photoType: 'CHECK_OUT',
        timestamp: row.recorded_at || null,
        latitude: row.latitude ?? null,
        longitude: row.longitude ?? null,
        accuracyMeters: row.location_accuracy_meters ?? null,
        distanceMeters: row.distance_meters ?? null,
      })
    }
    setPhotoModal({
      recordId: row.id,
      photoType,
      employeeName: row.full_name,
      employeeCode: row.employee_code,
      officeName: row.office_name || 'Not assigned',
      attendanceDate: row.attendance_date || dailyDate,
      timestamp: row.recorded_at || null,
      latitude: row.latitude ?? null,
      longitude: row.longitude ?? null,
      accuracyMeters: row.location_accuracy_meters ?? null,
      distanceMeters: row.distance_meters ?? null,
      availablePhotos,
    })
  }

  return (
    <section className="att-page">
      <header className="att-header">
        <div>
          <span className="att-eyebrow">Workspace / Attendance</span>
          <h2>Attendance &amp; Reports</h2>
          <p>Timing rules (2h early · 30m grace · auto half-day), custom date-range reports, and exports.</p>
        </div>
        <div className="att-header-actions">
          <div className="att-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'reports'} className={tab === 'reports' ? 'is-active' : ''} onClick={() => setTab('reports')}>
              <CalendarRange size={14} /> Reports
            </button>
            <button type="button" role="tab" aria-selected={tab === 'daily'} className={tab === 'daily' ? 'is-active' : ''} onClick={() => { setDailyLoading(true); setTab('daily') }}>
              <ClipboardList size={14} /> Daily Logs
            </button>
            <button type="button" role="tab" aria-selected={tab === 'policy'} className={tab === 'policy' ? 'is-active' : ''} onClick={() => setTab('policy')}>
              <Settings2 size={14} /> Timing Policy
            </button>
          </div>
          {tab === 'reports' && (
            <div className="att-export-bar">
              <button type="button" className="att-btn" disabled={Boolean(exportBusy) || (reportMode === 'individual' && !selectedEmployeeId)} onClick={() => void handleExport('csv')}>
                <Download size={14} /> {exportBusy === 'csv' ? 'Exporting…' : 'CSV'}
              </button>
              <button type="button" className="att-btn" disabled={Boolean(exportBusy) || (reportMode === 'individual' && !selectedEmployeeId)} onClick={() => void handleExport('excel')}>
                <FileSpreadsheet size={14} /> {exportBusy === 'excel' ? 'Exporting…' : 'Excel'}
              </button>
              <button type="button" className="att-btn" onClick={() => window.print()}>
                <Printer size={14} /> PDF / Print
              </button>
            </div>
          )}
        </div>
      </header>

      {/* REPORTS TAB */}
      {tab === 'reports' && (
        <>
          <div className="att-card">
            <div className="att-filters">
              <div className="att-field">
                <label>Report View</label>
                <select value={reportMode} onChange={(e) => { setReportMode(e.target.value); setPage(1); setReportLoading(true) }}>
                  <option value="all">All employees</option>
                  <option value="individual">Individual employee</option>
                </select>
              </div>
              {reportMode === 'individual' && (
                <div className="att-field" style={{ minWidth: 210 }}>
                  <label>Employee</label>
                  <select value={selectedEmployeeId} onChange={(e) => { setSelectedEmployeeId(e.target.value); setReportLoading(Boolean(e.target.value)) }}>
                    <option value="">Select employee…</option>
                    {employeeOptions.map((emp) => (
                      <option key={emp.id} value={emp.id}>{emp.full_name} ({emp.employee_code})</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="att-field">
                <label>Start Date</label>
                <input type="date" value={startDate} max={endDate} onChange={(e) => { setStartDate(e.target.value); setPage(1); setReportLoading(true) }} />
              </div>
              <div className="att-field">
                <label>End Date</label>
                <input type="date" value={endDate} min={startDate} onChange={(e) => { setEndDate(e.target.value); setPage(1); setReportLoading(true) }} />
              </div>
              {reportMode === 'all' && (
                <>
                  <div className="att-field">
                    <label>Office</label>
                    <select value={officeId} onChange={(e) => { setOfficeId(e.target.value); setPage(1); setReportLoading(true) }}>
                      <option value="">All authorized</option>
                      {offices.map((o) => <option key={o.id} value={o.id}>{o.office_name}</option>)}
                    </select>
                  </div>
                  <div className="att-field">
                    <label>Department</label>
                    <select value={department} onChange={(e) => { setDepartment(e.target.value); setPage(1); setReportLoading(true) }}>
                      <option value="">All</option>
                      {departmentOptions.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                  <div className="att-field">
                    <label>Designation</label>
                    <select value={designation} onChange={(e) => { setDesignation(e.target.value); setPage(1); setReportLoading(true) }}>
                      <option value="">All</option>
                      {designationOptions.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                </>
              )}
              <div className="att-field">
                <label>Shift</label>
                <select value={shiftId} onChange={(e) => { setShiftId(e.target.value); setPage(1); setReportLoading(true) }}>
                  <option value="">All shifts</option>
                  {shifts.map((s) => <option key={s.id} value={s.id}>{s.schedule_name}</option>)}
                </select>
              </div>
              <div className="att-field">
                <label>Status</label>
                <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); setReportLoading(true) }}>
                  <option value="">All statuses</option>
                  <option value="PRESENT">Present</option>
                  <option value="HALF_DAY">Half day</option>
                  <option value="ABSENT">Absent</option>
                  <option value="LEAVE">Approved leave</option>
                  <option value="WEEKLY_HOLIDAY">Weekly holiday</option>
                  <option value="COMPANY_HOLIDAY">Company holiday</option>
                </select>
              </div>
              {reportMode === 'all' && (
                <div className="att-search">
                  <Search size={14} />
                  <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} placeholder="Employee name or ID" />
                </div>
              )}
              <button type="button" className="att-btn att-btn--primary" onClick={() => void loadReport()} disabled={reportLoading}>
                <RefreshCw size={14} /> Refresh
              </button>
            </div>
          </div>

          {reportError && <div className="att-banner att-banner--error" role="alert"><AlertTriangle size={15} /><span>{reportError}</span></div>}
          {actionNotice && <div className="att-banner att-banner--success" role="status"><CheckCircle2 size={15} /><span>{actionNotice}</span></div>}

          {reportMode === 'individual' ? (
            !selectedEmployeeId ? (
              <div className="att-card att-card-pad att-empty">
                <Users size={24} style={{ margin: '0 auto 6px', color: '#8ab8a1' }} />
                Choose an employee above to view their custom date-range attendance report.
              </div>
            ) : individualReport ? (
              <>
                <div className="att-kpi-grid">
                  <div className="att-kpi"><span>Scheduled working days</span><strong>{individualReport.summary.total_scheduled_working_days}</strong></div>
                  <div className="att-kpi"><span>Present days</span><strong>{individualReport.summary.present_days}</strong></div>
                  <div className="att-kpi"><span>Half days</span><strong>{individualReport.summary.half_days}</strong></div>
                  <div className="att-kpi"><span>Absent days</span><strong>{individualReport.summary.absent_days}</strong></div>
                  <div className="att-kpi"><span>Approved leave</span><strong>{individualReport.summary.approved_leave_days}</strong></div>
                  <div className="att-kpi"><span>Weekly / Company hols</span><strong>{individualReport.summary.weekly_holidays} / {individualReport.summary.company_holidays}</strong></div>
                  <div className="att-kpi"><span>Late arrivals</span><strong>{individualReport.summary.late_arrivals}</strong></div>
                  <div className="att-kpi"><span>Working hours</span><strong>{individualReport.summary.total_working_hours}h</strong></div>
                  <div className="att-kpi"><span>Attendance %</span><strong>{individualReport.summary.attendance_percentage}%</strong></div>
                </div>

                <div className="att-card">
                  <div className="att-card-pad" style={{ borderBottom: '1px solid #ebf0ec', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      <strong>{individualReport.employee.full_name} ({individualReport.employee.employee_code})</strong>
                      <div className="att-note">
                        {individualReport.employee.designation || 'Employee'} · {individualReport.employee.department || '—'} · {individualReport.employee.office_name}
                      </div>
                    </div>
                    <div className="att-note">
                      Period: {individualReport.period.start_date} to {individualReport.period.end_date} · Policy: {individualReport.policy.early_check_in_minutes}m early / {individualReport.policy.grace_minutes}m grace (IST)
                    </div>
                  </div>
                  <div className="att-table-wrap">
                    <table className="att-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Shift</th>
                          <th>Scheduled</th>
                          <th>Actual Check-In</th>
                          <th>Actual Check-Out</th>
                          <th>Late</th>
                          <th>Duration</th>
                          <th>Status</th>
                          <th>Office</th>
                          <th>Photos</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {individualReport.daily_records.length === 0 ? (
                          <tr><td colSpan="11" className="att-empty">No rows match the selected filters.</td></tr>
                        ) : individualReport.daily_records.map((row) => (
                          <tr key={row.date}>
                            <td><strong>{row.date}</strong></td>
                            <td>{row.shift_name || '—'}</td>
                            <td>{row.scheduled_start ? <>{row.scheduled_start.slice(11, 16)} – {row.scheduled_end?.slice(11, 16) || '—'}</> : '—'}</td>
                            <td>{formatTimeOnly(row.check_in_at)}</td>
                            <td>
                              {formatTimeOnly(row.check_out_at)}
                              {row.check_out_source === 'AUTO_CHECKOUT' && <small>Auto checkout</small>}
                              {row.check_out_source === 'ADMIN_CHECKOUT' && <small className="att-corrected-note">Admin checkout</small>}
                            </td>
                            <td>{row.late_minutes != null ? `${row.late_minutes} min` : '—'}</td>
                            <td>{row.working_duration}</td>
                            <td>
                              <span className={`att-pill att-pill--${row.status.toLowerCase()}`}>{formatStatusLabel(row.status)}</span>
                              {row.manually_corrected && <small className="att-corrected-note">{row.correction_label || 'Manually corrected'}</small>}
                              {row.is_legacy && !row.manually_corrected && <small>Legacy fallback</small>}
                            </td>
                            <td>{row.office_name || '—'}</td>
                            <td>
                              <div className="att-photo-cell">
                                <div className="att-photo-slot">
                                  <span className="att-photo-slot-label">In</span>
                                  {row.has_check_in_photo && (row.check_in_record_id || row.check_out_record_id) ? (
                                    <button
                                      type="button"
                                      className="att-photo-btn"
                                      onClick={() => openReportPhotoModal(row, individualReport.employee, 'CHECK_IN')}
                                    >
                                      <Camera size={12} /> View Photo
                                    </button>
                                  ) : (
                                    <span className="att-photo-none">{row.check_in_at ? 'No photo' : '—'}</span>
                                  )}
                                </div>
                                <div className="att-photo-slot">
                                  <span className="att-photo-slot-label">Out</span>
                                  {row.has_check_out_photo && (row.check_out_record_id || row.check_in_record_id) ? (
                                    <button
                                      type="button"
                                      className="att-photo-btn"
                                      onClick={() => openReportPhotoModal(row, individualReport.employee, 'CHECK_OUT')}
                                    >
                                      <Camera size={12} /> View Photo
                                    </button>
                                  ) : (
                                    <span className="att-photo-none">
                                      {row.check_out_source === 'AUTO_CHECKOUT'
                                        ? 'Auto'
                                        : row.check_out_source === 'ADMIN_CHECKOUT'
                                          ? 'Admin'
                                          : row.check_out_at
                                            ? 'No photo'
                                            : '—'}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td>
                              <AttendanceRowActions
                                canForceCheckout={Boolean(row.check_in_at && !row.check_out_at)}
                                onSelect={(action) => setCorrectionModal({
                                  action,
                                  target: {
                                    employee_id: individualReport.employee.id,
                                    employee_code: individualReport.employee.employee_code,
                                    full_name: individualReport.employee.full_name,
                                    office_name: row.office_name || individualReport.employee.office_name,
                                    attendance_date: row.date,
                                    attendance_record_id: row.check_in_record_id || null,
                                    current_status: row.status,
                                  },
                                })}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            ) : (
              <div className="att-card att-card-pad att-empty">{reportLoading ? 'Loading employee report…' : 'No report data available.'}</div>
            )
          ) : (
            <>
              {allReport?.totals && (
                <div className="att-kpi-grid">
                  <div className="att-kpi"><span>Employees in scope</span><strong>{allReport.totals.employees}</strong></div>
                  <div className="att-kpi"><span>Present days</span><strong>{allReport.totals.present_days}</strong></div>
                  <div className="att-kpi"><span>Half days</span><strong>{allReport.totals.half_days}</strong></div>
                  <div className="att-kpi"><span>Absent days</span><strong>{allReport.totals.absent_days}</strong></div>
                  <div className="att-kpi"><span>Approved leave</span><strong>{allReport.totals.approved_leave_days}</strong></div>
                  <div className="att-kpi"><span>Late arrivals</span><strong>{allReport.totals.late_arrivals}</strong></div>
                  <div className="att-kpi"><span>Total hours</span><strong>{allReport.totals.total_working_hours}h</strong></div>
                </div>
              )}

              <div className="att-card">
                <div className="att-table-wrap">
                  <table className="att-table">
                    <thead>
                      <tr>
                        <th><button type="button" onClick={() => toggleSort('full_name')}>Employee <ArrowUpDown size={12} /></button></th>
                        <th>Office</th>
                        <th><button type="button" onClick={() => toggleSort('present_days')}>Present <ArrowUpDown size={12} /></button></th>
                        <th><button type="button" onClick={() => toggleSort('half_days')}>Half-Day <ArrowUpDown size={12} /></button></th>
                        <th><button type="button" onClick={() => toggleSort('absent_days')}>Absent <ArrowUpDown size={12} /></button></th>
                        <th><button type="button" onClick={() => toggleSort('approved_leave_days')}>Leave <ArrowUpDown size={12} /></button></th>
                        <th><button type="button" onClick={() => toggleSort('late_arrivals')}>Late <ArrowUpDown size={12} /></button></th>
                        <th><button type="button" onClick={() => toggleSort('total_working_minutes')}>Hours <ArrowUpDown size={12} /></button></th>
                        <th><button type="button" onClick={() => toggleSort('attendance_percentage')}>Attendance % <ArrowUpDown size={12} /></button></th>
                        <th>Detail</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reportLoading ? (
                        <tr><td colSpan="10" className="att-empty">Generating report…</td></tr>
                      ) : !allReport?.employees?.length ? (
                        <tr><td colSpan="10" className="att-empty">No employees match the selected filters.</td></tr>
                      ) : allReport.employees.map((row) => (
                        <tr key={row.employee_id}>
                          <td><strong>{row.full_name}</strong><small>{row.employee_code} · {row.designation}</small></td>
                          <td>{row.office_name}</td>
                          <td>{row.present_days}</td>
                          <td>{row.half_days}</td>
                          <td>{row.absent_days}</td>
                          <td>{row.approved_leave_days}</td>
                          <td>{row.late_arrivals}</td>
                          <td>{row.total_working_hours}h</td>
                          <td><strong>{row.attendance_percentage}%</strong></td>
                          <td>
                            <button
                              type="button"
                              className="att-btn"
                              style={{ height: 30, padding: '0 9px', fontSize: 11.5 }}
                              onClick={() => { setSelectedEmployeeId(String(row.employee_id)); setReportMode('individual'); setReportLoading(true) }}
                            >
                              View
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {allReport?.pagination && (
                  <div className="att-pagination">
                    <span>Showing {allReport.employees.length} of {allReport.pagination.total} employee{allReport.pagination.total === 1 ? '' : 's'}</span>
                    <div>
                      <button type="button" className="att-btn" disabled={page <= 1} onClick={() => { setPage((p) => p - 1); setReportLoading(true) }}>Previous</button>
                      <button type="button" className="att-btn" disabled={page >= allReport.pagination.total_pages} onClick={() => { setPage((p) => p + 1); setReportLoading(true) }}>Next</button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}

      {/* DAILY LOGS TAB */}
      {tab === 'daily' && (
        <>
          <div className="att-card att-filters">
            <div className="att-field">
              <label>Attendance Date (UTC filter)</label>
              <input aria-label="Attendance date" type="date" value={dailyDate} onChange={(e) => { setDailyDate(e.target.value); setDailyLoading(true) }} />
            </div>
            <button type="button" className="att-btn att-btn--primary" onClick={() => void loadDaily()} disabled={dailyLoading}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
          {dailyError && <div className="att-banner att-banner--error" role="alert"><AlertTriangle size={15} /><span>{dailyError}</span></div>}
          {actionNotice && <div className="att-banner att-banner--success" role="status"><CheckCircle2 size={15} /><span>{actionNotice}</span></div>}
          <div className="att-kpi-grid">
            <div className="att-kpi"><span>Employees present</span><strong>{dailySummary?.employees_present ?? '—'}</strong></div>
            <div className="att-kpi"><span>Check ins</span><strong>{dailySummary?.check_ins ?? '—'}</strong></div>
            <div className="att-kpi"><span>Check outs</span><strong>{dailySummary?.check_outs ?? '—'}</strong></div>
            <div className="att-kpi"><span>Active employees</span><strong>{dailySummary?.active_employees ?? '—'}</strong></div>
            <div className="att-kpi"><span>Check-in photos</span><strong>{dailyLoading ? '—' : dailyCheckInPhotoCount}</strong></div>
            <div className="att-kpi"><span>Check-out photos</span><strong>{dailyLoading ? '—' : dailyCheckOutPhotoCount}</strong></div>
          </div>
          <div className="att-card">
            <div className="att-table-wrap">
              <table className="att-table">
                <thead>
                  <tr><th>Employee</th><th>Type</th><th>Time (IST)</th><th>Scheduled shift</th><th>Office</th><th>Verification</th><th>Location</th><th>Photos</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {dailyLoading ? (
                    <tr><td colSpan="9" className="att-empty">Loading attendance…</td></tr>
                  ) : !dailyRecords.length ? (
                    <tr><td colSpan="9" className="att-empty">No attendance records for this date.</td></tr>
                  ) : dailyRecords.map((row) => (
                    <tr key={row.id}>
                      <td><strong>{row.full_name}</strong><small>{row.employee_code}</small></td>
                      <td><span className={`att-pill att-pill--${row.attendance_type.toLowerCase()}`}>{formatStatusLabel(row.attendance_type)}</span></td>
                      <td>{formatDateTime(row.recorded_at)}</td>
                      <td>{row.schedule_name ? <>{row.schedule_name}<small>{row.scheduled_shift_start?.slice(11, 16) || '—'} – {row.scheduled_shift_end?.slice(11, 16) || '—'}</small></> : 'Unscheduled / legacy'}{row.attendance_source === 'AUTO_CHECKOUT' && <small>Automatic checkout</small>}{row.attendance_source === 'ADMIN_CHECKOUT' && <small className="att-corrected-note">Admin force checkout</small>}</td>
                      <td>{row.office_name || 'Not assigned'}</td>
                      <td>{formatVerificationLabel(row)}</td>
                      <td>{row.distance_meters == null ? 'Unavailable' : `${row.distance_meters} m · ±${row.location_accuracy_meters} m`}</td>
                      <td>
                        <div className="att-photo-cell">
                          {(row.attendance_type === 'CHECK_IN' || row.has_check_in_photo) && (
                            <div className="att-photo-slot">
                              <span className="att-photo-slot-label">In</span>
                              {row.has_check_in_photo ? (
                                <button
                                  type="button"
                                  className="att-photo-btn"
                                  onClick={() => openDailyPhotoModal(row, 'CHECK_IN')}
                                >
                                  <Camera size={12} /> View Photo
                                </button>
                              ) : (
                                <span className="att-photo-none">No photo</span>
                              )}
                            </div>
                          )}
                          {(row.attendance_type === 'CHECK_OUT' || row.has_check_out_photo) && (
                            <div className="att-photo-slot">
                              <span className="att-photo-slot-label">Out</span>
                              {row.has_check_out_photo ? (
                                <button
                                  type="button"
                                  className="att-photo-btn"
                                  onClick={() => openDailyPhotoModal(row, 'CHECK_OUT')}
                                >
                                  <Camera size={12} /> View Photo
                                </button>
                              ) : (
                                <span className="att-photo-none">
                                  {row.attendance_source === 'AUTO_CHECKOUT'
                                    ? 'Auto'
                                    : row.attendance_source === 'ADMIN_CHECKOUT'
                                      ? 'Admin'
                                      : 'No photo'}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                      <td>
                        <AttendanceRowActions
                          canForceCheckout={row.attendance_type === 'CHECK_IN' && !Number(row.has_checkout)}
                          onSelect={(action) => setCorrectionModal({
                            action,
                            target: {
                              employee_id: row.employee_id,
                              employee_code: row.employee_code,
                              full_name: row.full_name,
                              office_name: row.office_name || 'Unassigned',
                              attendance_date: row.attendance_date || dailyDate,
                              attendance_record_id: row.attendance_type === 'CHECK_IN' ? row.id : null,
                              current_status: row.attendance_classification || row.attendance_type,
                            },
                          })}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* TIMING POLICY TAB */}
      {tab === 'policy' && (
        <div className="att-card att-card-pad">
          <h3 style={{ margin: '0 0 6px', fontSize: 16, color: '#182620' }}>Office Attendance Timing Policy</h3>
          <p className="att-note">
            Check-ins are evaluated in <strong>Asia/Kolkata</strong> against the employee’s assigned shift start time.
            Checking in between <code>shift_start - early_check_in_minutes</code> and <code>shift_start + grace_minutes</code> is classified as <strong>PRESENT</strong>.
            Checking in later than the grace period records the actual timestamp and classifies the day as <strong>HALF_DAY</strong>.
            Requires migration <code>031</code> (<code>npm.cmd run db:migrate:attendance-timing</code>) to persist custom per-office overrides; defaults are 120 min / 30 min.
          </p>

          <form onSubmit={savePolicy} style={{ marginTop: 14, display: 'grid', gap: 12 }}>
            <div className="att-policy-grid">
              <div className="att-field">
                <label>Office</label>
                <select value={policyOfficeId} onChange={(e) => setPolicyOfficeId(e.target.value)}>
                  {offices.map((o) => <option key={o.id} value={o.id}>{o.office_name}</option>)}
                </select>
              </div>
              <div className="att-field">
                <label>Early check-in window (minutes, 0–360)</label>
                <input type="number" min="0" max="360" value={earlyMinutes} onChange={(e) => setEarlyMinutes(e.target.value)} />
              </div>
              <div className="att-field">
                <label>Grace period after shift start (minutes, 0–240)</label>
                <input type="number" min="0" max="240" value={graceMinutes} onChange={(e) => setGraceMinutes(e.target.value)} />
              </div>
            </div>
            <p className="att-note">Current source: <strong>{policySource}</strong></p>
            {policyError && <div className="att-banner att-banner--error"><AlertTriangle size={15} /><span>{policyError}</span></div>}
            {policyMsg && <div className="att-banner att-banner--success"><CheckCircle2 size={15} /><span>{policyMsg}</span></div>}
            <div>
              <button type="submit" className="att-btn att-btn--primary" disabled={policySaving || !policyOfficeId}>
                {policySaving ? 'Saving…' : 'Save Timing Policy'}
              </button>
            </div>
          </form>
        </div>
      )}

      <p className="att-note">
        Check-in and check-out require GPS geofence verification and a fresh front-camera photo. Photos are served privately to authorized administrators only.
        Automatic checkouts run without a photo and never overwrite check-in timing classification.
        Historical records without stored classification show derived display status without modifying database rows.
      </p>

      {photoModal && (
        <AttendancePhotoModal
          target={photoModal}
          onClose={() => setPhotoModal(null)}
          onSelectPhoto={(next) => setPhotoModal((prev) => (prev ? { ...prev, ...next } : prev))}
        />
      )}

      {correctionModal && (
        <AttendanceCorrectionModal
          key={`${correctionModal.action}-${correctionModal.target.employee_id}-${correctionModal.target.attendance_date}`}
          action={correctionModal.action}
          target={correctionModal.target}
          onClose={() => setCorrectionModal(null)}
          onCompleted={(completedAction, result) => {
            const label = completedAction.replaceAll('_', ' ').toLowerCase()
            const extra = completedAction === 'FORCE_CHECKOUT'
              ? result?.tracking_stopped ? ' Background location tracking stopped.' : ''
              : ''
            setActionNotice(`Attendance update saved (${label}).${extra}`)
            setCorrectionModal(null)
            if (tab === 'daily') void loadDaily()
            else if (tab === 'reports') void loadReport()
          }}
        />
      )}
    </section>
  )
}
