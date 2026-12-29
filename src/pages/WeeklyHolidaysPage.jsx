import { useEffect, useState } from 'react'
import { CalendarDays, Check, RefreshCw, Settings2, X } from 'lucide-react'
import { getApiErrorMessage, weeklyHolidayApi } from '../services/api'

const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
function mondayOf(date) { const value = new Date(`${date}T00:00:00`); value.setDate(value.getDate() - ((value.getDay() + 6) % 7)); return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}` }
const today = () => mondayOf(new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10))

export default function WeeklyHolidaysPage() {
  const [offices, setOffices] = useState([])
  const [officeId, setOfficeId] = useState('')
  const [week, setWeek] = useState(today())
  const [filters, setFilters] = useState({ employee_id: '', designation: '', status: '', missing: false })
  const [records, setRecords] = useState([])
  const [settings, setSettings] = useState({ employee_selection_enabled: true, approval_required: false, comp_off_approval_required: true, finalization_hours: 24 })
  const [override, setOverride] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => { weeklyHolidayApi.offices().then((items) => { setOffices(items); if (items[0]) setOfficeId(String(items[0].id)) }).catch((e) => setError(getApiErrorMessage(e))) }, [])
  async function load() {
    if (!officeId) return
    setBusy(true); setError('')
    try {
      const [data, officeSettings] = await Promise.all([
        weeklyHolidayApi.list({ week_start: week, office_id: officeId, employee_id: filters.employee_id || undefined, designation: filters.designation || undefined, status: filters.status || undefined, missing: filters.missing ? 'true' : undefined }),
        weeklyHolidayApi.settings(officeId),
      ])
      setRecords(data.records); setSettings(officeSettings)
    } catch (e) { setError(getApiErrorMessage(e)) } finally { setBusy(false) }
  }
  useEffect(() => { load() }, [officeId, week, filters.employee_id, filters.designation, filters.status, filters.missing])

  async function changeSettings(key, value) {
    const next = { ...settings, [key]: value, office_id: officeId }
    setSettings(next)
    try { const saved = await weeklyHolidayApi.updateSettings(next); setSettings(saved); setNotice('Weekly holiday settings saved.') } catch (e) { setError(getApiErrorMessage(e)); load() }
  }
  async function review(row, decision) {
    try { await weeklyHolidayApi.review(row.employee_id, week, decision); setNotice(`Holiday selection ${decision.toLowerCase()}d.`); await load() } catch (e) { setError(getApiErrorMessage(e)) }
  }
  async function saveOverride(event) {
    event.preventDefault()
    try { await weeklyHolidayApi.override(override.employee_id, week, { weekday: Number(override.weekday), reason: override.reason }); setOverride(null); setNotice('Holiday overridden and recorded in the audit trail.'); await load() } catch (e) { setError(getApiErrorMessage(e)) }
  }

  return <section className="weekly-holidays-page">
    <div className="attendance-heading"><div><span className="employee-page-breadcrumb">Workspace <span>/</span> Weekly holidays</span><h2>Weekly holiday management</h2><p>Review employee selections and manage office holiday rules.</p></div><button className="employee-button employee-button--quiet" onClick={load}><RefreshCw size={15} /> Refresh</button></div>
    {error && <div className="attendance-error" role="alert">{error}</div>}{notice && <div className="weekly-holiday-notice">{notice}<button onClick={() => setNotice('')}>Dismiss</button></div>}
    <section className="weekly-holiday-settings"><header><div><Settings2 size={18} /><div><strong>Office holiday settings</strong><small>Employees can select one holiday in each open week.</small></div></div><label className="weekly-holiday-office">Office<select value={officeId} onChange={(event) => setOfficeId(event.target.value)}>{offices.map((office) => <option key={office.id} value={office.id}>{office.office_name}</option>)}</select></label></header><div className="weekly-holiday-setting-controls"><label><input type="checkbox" checked={settings.employee_selection_enabled} onChange={(event) => changeSettings('employee_selection_enabled', event.target.checked)} /> Allow employee selection</label><label><input type="checkbox" checked={settings.approval_required} onChange={(event) => changeSettings('approval_required', event.target.checked)} /> Require admin approval</label><label><input type="checkbox" checked={settings.comp_off_approval_required ?? true} onChange={(event) => changeSettings('comp_off_approval_required', event.target.checked)} /> Require Comp-Off credit approval</label><label className="weekly-cutoff">Finalize selections <span><input type="number" min="0" max="168" value={settings.finalization_hours} onChange={(event) => setSettings((current) => ({ ...current, finalization_hours: Number(event.target.value) }))} onBlur={(event) => changeSettings('finalization_hours', Number(event.target.value))} /> hours before week</span></label></div></section>
    <div className="weekly-holiday-filters"><label>Week starting Monday<input type="date" value={week} onChange={(event) => setWeek(mondayOf(event.target.value))} /></label><label>Employee ID<input placeholder="Search employee ID" value={filters.employee_id} onChange={(event) => setFilters({ ...filters, employee_id: event.target.value })} /></label><label>Designation<input placeholder="Filter designation" value={filters.designation} onChange={(event) => setFilters({ ...filters, designation: event.target.value })} /></label><label>Status<select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="">All</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option></select></label><label className="weekly-missing-filter"><input type="checkbox" checked={filters.missing} onChange={(event) => setFilters({ ...filters, missing: event.target.checked })} /> Not selected</label></div>
    <div className="attendance-table-card"><div className="attendance-table-wrap"><table className="attendance-table weekly-holiday-table"><thead><tr><th>Employee</th><th>Designation</th><th>Office</th><th>Weekly holiday</th><th>Method</th><th>Status</th><th>Actions</th></tr></thead><tbody>{busy ? <tr><td colSpan="7" className="attendance-empty">Loading weekly holidays…</td></tr> : !records.length ? <tr><td colSpan="7" className="attendance-empty">No employees match these filters.</td></tr> : records.map((row) => <tr key={row.employee_id}><td><strong>{row.full_name}</strong><small>{row.employee_code}</small></td><td>{row.designation || '—'}</td><td>{row.office_name || 'Not assigned'}</td><td>{row.holiday_date ? <>{days[row.holiday_weekday]}<small>{new Date(`${row.holiday_date}T00:00:00`).toLocaleDateString()}</small></> : <span className="weekly-missing-pill">Not selected</span>}</td><td>{row.selection_mode || '—'}</td><td>{row.approval_status ? <span className={`weekly-status weekly-status-${row.approval_status.toLowerCase()}`}>{row.approval_status}</span> : '—'}{row.override_reason && <small>Override: {row.override_reason}</small>}</td><td className="weekly-row-actions">{row.approval_status === 'PENDING' && <><button title="Approve" onClick={() => review(row, 'APPROVE')}><Check size={15} /> Approve</button><button title="Reject" onClick={() => review(row, 'REJECT')}><X size={15} /> Reject</button></>}<button onClick={() => setOverride({ employee_id: row.employee_id, weekday: row.holiday_weekday ?? 1, reason: '' })}>Override</button></td></tr>)}</tbody></table></div></div>
    {override && <div className="employee-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOverride(null) }}><form className="employee-modal weekly-override-modal" role="dialog" aria-modal="true" onSubmit={saveOverride}><header className="employee-modal-header"><div><span className="employee-eyebrow">ADMIN OVERRIDE</span><h2>Change weekly holiday</h2><p>The reason and new weekday will be saved in the audit record.</p></div><button type="button" className="employee-icon-button" onClick={() => setOverride(null)}><X size={17} /></button></header><label>Holiday weekday<select value={override.weekday} onChange={(event) => setOverride({ ...override, weekday: event.target.value })}>{days.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label><label>Reason<textarea required minLength={5} maxLength={500} value={override.reason} onChange={(event) => setOverride({ ...override, reason: event.target.value })} placeholder="Reason for changing this selection" /></label><footer className="employee-modal-actions"><button type="button" className="employee-button employee-button--quiet" onClick={() => setOverride(null)}>Cancel</button><button className="employee-button employee-button--primary">Save override</button></footer></form></div>}
  </section>
}
