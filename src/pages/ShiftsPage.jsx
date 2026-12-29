import { useEffect, useState } from 'react'
import { Clock3, Edit3, Plus, RefreshCw, Trash2, X } from 'lucide-react'
import { getApiErrorMessage, officesApi, shiftsApi } from '../services/api'

const weekdays = [['Monday', 1], ['Tuesday', 2], ['Wednesday', 3], ['Thursday', 4], ['Friday', 5], ['Saturday', 6], ['Sunday', 0]]
const blank = { schedule_name: '', designation: '', office_id: '', break_minutes: 0, assignment_mode: 'DESIGNATION', days: [1, 2, 3, 4, 5], periods: [{ start_time: '10:00', end_time: '19:00' }], employee_ids: [], is_active: true }
const timeLabel = (value) => String(value || '').slice(0, 5)

export default function ShiftsPage() {
  const [schedules, setSchedules] = useState([])
  const [offices, setOffices] = useState([])
  const [designations, setDesignations] = useState([])
  const [filters, setFilters] = useState({ designation: '', office_id: '', status: '' })
  const [form, setForm] = useState(null)
  const [editing, setEditing] = useState(null)
  const [employees, setEmployees] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function reload() { setBusy(true); try { setSchedules(await shiftsApi.list(filters)); setError('') } catch (e) { setError(getApiErrorMessage(e)) } finally { setBusy(false) } }
  useEffect(() => { officesApi.list().then(setOffices).catch((e) => setError(getApiErrorMessage(e))) }, [])
  useEffect(() => { reload() }, [filters.designation, filters.office_id, filters.status])

  async function openEditor(schedule = null) {
    const next = schedule ? { ...schedule, periods: schedule.periods.map((period) => ({ start_time: timeLabel(period.start_time), end_time: timeLabel(period.end_time) })), employee_ids: schedule.employee_ids || [] } : { ...blank, office_id: offices[0]?.id || '' }
    setEditing(schedule); setForm(next); setError(''); setEmployees([])
    if (next.office_id) {
      try { setDesignations(await shiftsApi.designations(next.office_id)) } catch (e) { setError(getApiErrorMessage(e)) }
    } else setDesignations([])
    if (next.office_id && next.designation && next.assignment_mode === 'SELECTED') {
      try { setEmployees(await shiftsApi.employees(next.office_id, next.designation)) } catch (e) { setError(getApiErrorMessage(e)) }
    }
  }

  async function refreshEmployees(next) {
    setForm(next)
    if (next.office_id !== form?.office_id && next.office_id) {
      try { setDesignations(await shiftsApi.designations(next.office_id)) } catch (e) { setError(getApiErrorMessage(e)) }
    }
    if (next.office_id && next.designation && next.assignment_mode === 'SELECTED') {
      try { setEmployees(await shiftsApi.employees(next.office_id, next.designation)) } catch (e) { setError(getApiErrorMessage(e)) }
    } else setEmployees([])
  }

  async function save(event) {
    event.preventDefault()
    if (editing && !window.confirm('Save these schedule changes? They will affect future attendance only.')) return
    setBusy(true); setError('')
    try {
      const body = { ...form, break_minutes: Number(form.break_minutes), periods: form.periods.map((period) => ({ start_time: period.start_time, end_time: period.end_time })) }
      if (editing) await shiftsApi.update(editing.id, body); else await shiftsApi.create(body)
      setForm(null); setNotice(editing ? 'Schedule updated.' : 'Schedule created.'); await reload()
    } catch (e) { setError(getApiErrorMessage(e)) } finally { setBusy(false) }
  }

  async function toggle(schedule) {
    if (!window.confirm(`${schedule.is_active ? 'Deactivate' : 'Activate'} “${schedule.schedule_name}”?`)) return
    setBusy(true)
    try { await shiftsApi.setActive(schedule.id, !schedule.is_active); setNotice('Schedule status updated.'); await reload() } catch (e) { setError(getApiErrorMessage(e)) } finally { setBusy(false) }
  }

  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  const updatePeriod = (index, key, value) => set('periods', form.periods.map((period, current) => current === index ? { ...period, [key]: value } : period))

  return <section className="shifts-page">
    <div className="shifts-heading"><div><h1>Shifts &amp; Schedules</h1><p>Build designation schedules, split shifts, and individual employee exceptions.</p></div><div className="shifts-heading-actions"><button className="employee-button employee-button--quiet" onClick={reload}><RefreshCw size={15} /> Refresh</button><button className="employee-button employee-button--primary" onClick={() => openEditor()}><Plus size={16} /> Create Schedule</button></div></div>
    {error && !form && <div className="attendance-error">{error}</div>}{notice && <div className="attendance-summary-card shifts-notice">{notice}<button onClick={() => setNotice('')}>Dismiss</button></div>}
    <div className="shifts-filters"><input aria-label="Filter designation" placeholder="Filter designation" value={filters.designation} onChange={(event) => setFilters({ ...filters, designation: event.target.value })} /><select aria-label="Filter office" value={filters.office_id} onChange={(event) => setFilters({ ...filters, office_id: event.target.value })}><option value="">All accessible offices</option>{offices.map((office) => <option key={office.id} value={office.id}>{office.office_name}</option>)}</select><select aria-label="Filter status" value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></div>
    <div className="attendance-table-card"><div className="attendance-table-wrap"><table className="attendance-table"><thead><tr><th>Schedule</th><th>Designation</th><th>Office</th><th>Periods</th><th>Days</th><th>Employees</th><th>Status</th><th>Actions</th></tr></thead><tbody>{busy && !form ? <tr><td colSpan="8">Loading schedules…</td></tr> : !schedules.length ? <tr><td colSpan="8">No schedules match these filters.</td></tr> : schedules.map((schedule) => <tr key={schedule.id}><td>{schedule.schedule_name}</td><td>{schedule.designation}</td><td>{schedule.office_name}</td><td>{schedule.periods.map((period) => `${timeLabel(period.start_time)}–${timeLabel(period.end_time)}`).join(' / ')}</td><td>{schedule.days.map((day) => weekdays.find((item) => item[1] === day)?.[0].slice(0, 3)).join(', ')}</td><td>{schedule.employee_count}</td><td>{schedule.is_active ? 'Active' : 'Inactive'}</td><td><button title="Edit schedule" onClick={() => openEditor(schedule)}><Edit3 size={15} /></button> <button onClick={() => toggle(schedule)}>{schedule.is_active ? 'Deactivate' : 'Activate'}</button></td></tr>)}</tbody></table></div></div>

    {form && <div className="employee-modal-backdrop shift-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setForm(null) }}><form className="employee-modal shift-editor" role="dialog" aria-modal="true" aria-labelledby="shift-editor-title" onSubmit={save}>
      <header className="shift-editor-header"><div><span className="shift-editor-eyebrow">SCHEDULE CONFIGURATION</span><h2 id="shift-editor-title">{editing ? 'Edit schedule' : 'Create schedule'}</h2><p>Set the work pattern, office and employees for this schedule.</p></div><button type="button" className="employee-icon-button" onClick={() => setForm(null)} aria-label="Close schedule editor"><X size={18} /></button></header>
      <div className="shift-editor-body">
        <div className="shift-editor-grid">
          <label className="shift-field shift-field-wide">Schedule name<input required maxLength={120} placeholder="e.g. Standard day shift" value={form.schedule_name} onChange={(event) => set('schedule_name', event.target.value)} /></label>
          <label className="shift-field">Designation<select required value={form.designation} onChange={(event) => refreshEmployees({ ...form, designation: event.target.value })}><option value="">Select designation</option>{form.designation && !designations.includes(form.designation) && <option value={form.designation}>{form.designation}</option>}{designations.map((designation) => <option key={designation} value={designation}>{designation}</option>)}</select></label>
          <label className="shift-field">Office<select required value={form.office_id} onChange={(event) => refreshEmployees({ ...form, office_id: event.target.value, designation: '', employee_ids: [] })}><option value="">Select office</option>{offices.map((office) => <option key={office.id} value={office.id}>{office.office_name}</option>)}</select></label>
          <label className="shift-field shift-field-wide">Assignment<select value={form.assignment_mode} onChange={(event) => refreshEmployees({ ...form, assignment_mode: event.target.value })}><option value="DESIGNATION">All active employees with this designation</option><option value="SELECTED">Selected employees only (exception schedule)</option></select><small>Individual schedules override the designation schedule.</small></label>
        </div>
        {form.assignment_mode === 'SELECTED' && <div className="shift-employee-picker"><div className="shift-section-heading"><strong>Choose employees</strong><span>{form.employee_ids.length} selected</span></div><div className="shift-employee-list">{employees.map((employee) => <label key={employee.id}><input type="checkbox" checked={form.employee_ids.includes(String(employee.id))} onChange={(event) => set('employee_ids', event.target.checked ? [...form.employee_ids, String(employee.id)] : form.employee_ids.filter((id) => id !== String(employee.id)))} /><span>{employee.full_name}<small>{employee.employee_code}</small></span></label>)}{!employees.length && <p>No active employees found for this office and designation.</p>}</div></div>}
        <section className="shift-editor-section"><div className="shift-section-heading"><div><h3>Working days</h3><p>Select the days this schedule repeats.</p></div></div><div className="shift-day-options">{weekdays.map(([day, value]) => <label className={form.days.includes(value) ? 'is-selected' : ''} key={value}><input type="checkbox" checked={form.days.includes(value)} onChange={(event) => set('days', event.target.checked ? [...form.days, value] : form.days.filter((item) => item !== value))} /><span>{day.slice(0, 3)}</span></label>)}</div></section>
        <section className="shift-editor-section shift-period-section"><div className="shift-section-heading"><div><h3>Daily shift periods</h3><p>Add one period for a standard shift, or multiple periods for a split shift.</p></div><label className="shift-break-field">Break duration <span><input type="number" min="0" max="600" value={form.break_minutes} onChange={(event) => set('break_minutes', event.target.value)} /> min</span></label></div>
          <div className="shift-period-list">{form.periods.map((period, index) => <div className="shift-period-row" key={index}><span className="shift-period-number">{String(index + 1).padStart(2, '0')}</span><label>Start time<input required type="time" value={period.start_time} onChange={(event) => updatePeriod(index, 'start_time', event.target.value)} /></label><span className="shift-period-arrow">to</span><label>End time<input required type="time" value={period.end_time} onChange={(event) => updatePeriod(index, 'end_time', event.target.value)} /></label><button className="shift-remove-period" type="button" onClick={() => set('periods', form.periods.filter((_, current) => current !== index))} disabled={form.periods.length < 2} aria-label={`Remove period ${index + 1}`}><Trash2 size={15} /> Remove</button></div>)}</div>
          <button className="shift-add-period" type="button" onClick={() => set('periods', [...form.periods, { start_time: '15:00', end_time: '19:00' }])}><Plus size={15} /> Add split-shift period</button>
        </section>
        {error && <div className="attendance-error" role="alert">{error}</div>}
      </div>
      <footer className="shift-editor-footer"><span><Clock3 size={15} /> Times use Asia/Kolkata</span><div><button type="button" className="employee-button employee-button--quiet" onClick={() => setForm(null)}>Cancel</button><button className="employee-button employee-button--primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Save schedule'}</button></div></footer>
    </form></div>}
  </section>
}
