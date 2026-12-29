import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Copy, Edit3, Eye, EyeOff, Plus, RefreshCw, Search, Trash2, Users, X } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { employeesApi, getApiErrorMessage, leaveApi, officesApi } from '../services/api'

const EMPLOYMENT_TYPE_META = {
  PROBATION: { label: 'Probation', entitlement: 1, description: '1 leave day per month' },
  REGULAR: { label: 'Regular', entitlement: 2, description: '2 leave days per month' },
}
const employmentTypeMeta = (type) => EMPLOYMENT_TYPE_META[String(type || '').toUpperCase()] || null
const formatEntitlement = (type, explicit) => {
  const days = explicit ?? employmentTypeMeta(type)?.entitlement
  if (days == null) return '—'
  return `${days} ${days === 1 ? 'day' : 'days'} / month`
}

const blankEmployee = { employee_code: '', full_name: '', email: '', mobile_number: '', department: '', designation: '', date_of_joining: '', office_id: '', role: 'EMPLOYEE', employment_status: 'ACTIVE', employment_type: '' }
const dateLabel = (value) => value ? new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${String(value).slice(0, 10)}T00:00:00`)) : '—'
const dateTimeLabel = (value) => {
  if (!value) return '—'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? String(value) : new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(parsed)
}

async function copyText(value) {
  if (!value) return false
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    return false
  }
}

function Alert({ notice, onClose }) {
  const [copyMessage, setCopyMessage] = useState('')
  if (!notice) return null
  async function copy(value, label) { setCopyMessage(await copyText(value) ? `${label} copied.` : 'Clipboard access is unavailable. Select and copy the value below.') }
  return <div className={`employee-alert employee-alert--${notice.type}`} role="status"><div><strong>{notice.message}</strong>{notice.employeeCode && <><small>Give the employee this ID and temporary password through your approved secure channel. The password is shown once and must be changed at first login.</small><code className="invitation-code">{notice.employeeCode}</code></>}{notice.temporaryPassword && <><small>Temporary password (shown once):</small><code className="invitation-code">{notice.temporaryPassword}</code></>}{copyMessage && <small>{copyMessage}</small>}</div>{(notice.employeeCode || notice.temporaryPassword) && <div className="invitation-actions">{notice.employeeCode && <button type="button" onClick={() => copy(notice.employeeCode, 'Employee ID')}><Copy size={14} /> Copy Employee ID</button>}{notice.temporaryPassword && <button type="button" onClick={() => copy(notice.temporaryPassword, 'Temporary password')}><Copy size={14} /> Copy password</button>}</div>}<button className="alert-close" type="button" onClick={onClose} aria-label="Dismiss notification"><X size={16} /></button></div>
}
function EmployeeForm({ mode, employee, offices, adminRole, busy, error, onCancel, onSubmit }) {
  const [form, setForm] = useState(() => employee ? {
    employee_code: employee.employee_code || '', full_name: employee.full_name || '', email: employee.email || '',
    mobile_number: employee.mobile_number || '', department: employee.department || '', designation: employee.designation || '',
    date_of_joining: employee.date_of_joining ? String(employee.date_of_joining).slice(0, 10) : '', office_id: employee.office_id ? String(employee.office_id) : '',
    role: employee.role || 'EMPLOYEE', employment_status: employee.employment_status || 'ACTIVE',
    employment_type: employee.employment_type || '',
  } : { ...blankEmployee })
  const [effectiveDate, setEffectiveDate] = useState('')
  const [typeChangeReason, setTypeChangeReason] = useState('')
  const [validation, setValidation] = useState('')
  const [initialPassword, setInitialPassword] = useState('')
  const [showInitialPassword, setShowInitialPassword] = useState(false)
  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))
  const isCreate = mode === 'create'
  const employmentTypeChanged = !isCreate && Boolean(form.employment_type) && form.employment_type !== (employee?.employment_type || '')

  function submit(event) {
    event.preventDefault()
    if (!form.employee_code.trim() || !form.full_name.trim() || !form.email.trim() || !form.department.trim() || !form.designation.trim()) {
      setValidation('Complete each required field before saving.')
      return
    }
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) { setValidation('Enter a valid email address.'); return }
    if (!EMPLOYMENT_TYPE_META[form.employment_type]) {
      setValidation('Select an employment type (PROBATION or REGULAR).')
      return
    }
    if (employmentTypeChanged && !effectiveDate) {
      setValidation('Select an effective date for the employment type change.')
      return
    }
    setValidation('')
    const profilePayload = {
      employee_code: form.employee_code.trim(), full_name: form.full_name.trim(), email: form.email.trim().toLowerCase(),
      mobile_number: form.mobile_number.trim() || null, department: form.department.trim() || null, designation: form.designation.trim() || null,
      date_of_joining: form.date_of_joining || null, office_id: form.office_id || null,
      employment_status: form.employment_status, ...(adminRole === 'SUPER_ADMIN' ? { role: form.role } : {}),
      ...(isCreate ? { employment_type: form.employment_type } : {}),
      ...(isCreate && initialPassword ? { initial_password: initialPassword } : {}),
    }
    onSubmit(
      profilePayload,
      employmentTypeChanged ? {
        employment_type: form.employment_type,
        effective_date: effectiveDate,
        reason: typeChangeReason.trim() || null,
      } : null,
    )
  }

  return <form className="employee-form" onSubmit={submit} noValidate>
    <div className="employee-modal-header"><div><span className="employee-eyebrow">EMPLOYEE RECORD</span><h2>{isCreate ? 'Add employee' : 'Edit employee'}</h2><p>{isCreate ? 'Create an employee account with Employee ID and password access.' : 'Update this employee’s information.'}</p></div><button className="employee-icon-button" type="button" onClick={onCancel} aria-label="Close"><X size={18} /></button></div>
    <div className="employee-form-grid">
      <label>Employee ID <em>Required</em><input autoFocus value={form.employee_code} onChange={update('employee_code')} maxLength={64} placeholder="e.g. SF-1042" required /></label>
      <label>Full name <em>Required</em><input value={form.full_name} onChange={update('full_name')} maxLength={160} placeholder="Employee full name" required /></label>
      <label>Email address <em>Required</em><input type="email" value={form.email} onChange={update('email')} maxLength={254} placeholder="name@company.com" required /></label>
      <label>Mobile number<input type="tel" value={form.mobile_number} onChange={update('mobile_number')} maxLength={32} placeholder="+1 555 010 2020" /></label>
      <label>Department <em>Required</em><input value={form.department} onChange={update('department')} maxLength={120} placeholder="Operations" required /></label>
      <label>Job designation <em>Required</em><input value={form.designation} onChange={update('designation')} maxLength={120} placeholder="Team coordinator" required /></label>
      <label>Date of joining<input type="date" value={form.date_of_joining} onChange={update('date_of_joining')} /></label>
      <label>Assigned office<select value={form.office_id} onChange={update('office_id')}><option value="">No office assigned</option>{offices.map((office) => <option key={office.id} value={office.id} disabled={office.status !== 'ACTIVE' && String(office.id) !== String(employee?.office_id)}>{office.office_name}{office.status !== 'ACTIVE' ? ' (inactive)' : ''}</option>)}</select>{!offices.some((office) => office.status === 'ACTIVE') && <small>No active offices are configured yet.</small>}</label>
      {adminRole === 'SUPER_ADMIN' && <label>System role<select value={form.role} onChange={update('role')}><option value="EMPLOYEE">Employee</option><option value="ADMIN">Admin</option><option value="SUPER_ADMIN">Super Admin</option></select></label>}
      <label>Employment status<select value={form.employment_status} onChange={update('employment_status')}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select><small>Controls login and account access only.</small></label>
      <label>Employment type <em>Required</em>
        <select value={form.employment_type} onChange={update('employment_type')} required>
          <option value="">Select employment type</option>
          <option value="PROBATION">PROBATION — 1 leave day per month</option>
          <option value="REGULAR">REGULAR — 2 leave days per month</option>
        </select>
        <small>{form.employment_type ? `Leave entitlement: ${EMPLOYMENT_TYPE_META[form.employment_type].description}` : 'Choose explicitly to assign monthly paid leave entitlement.'}</small>
      </label>
      {employmentTypeChanged && <>
        <label>Effective date <em>Required</em>
          <input type="date" value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} required />
          <small>New entitlement applies from this date; prior months are preserved.</small>
        </label>
        <label className="employee-form-span">Employment type change reason
          <input type="text" value={typeChangeReason} onChange={(event) => setTypeChangeReason(event.target.value)} maxLength={500} placeholder="e.g. Completed probation review" />
        </label>
      </>}
      {isCreate && <label>Initial password <span>(leave blank to generate)</span><span className="employee-password-input"><input type={showInitialPassword ? 'text' : 'password'} autoComplete="new-password" value={initialPassword} onChange={(event) => setInitialPassword(event.target.value)} minLength={12} maxLength={200} placeholder="At least 12 characters" /><button type="button" onClick={() => setShowInitialPassword((visible) => !visible)} aria-label={showInitialPassword ? 'Hide initial password' : 'Show initial password'}>{showInitialPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label>}
    </div>
    {(validation || error) && <div className="form-error employee-form-error" role="alert">{validation || error}</div>}
    {isCreate && <div className="invitation-note"><span className="invitation-note-dot" /><span>The password is stored as a bcrypt hash. The employee must change it at first login. A generated password is shown only once after creation.</span></div>}
    <div className="employee-modal-actions"><button className="employee-button employee-button--quiet" type="button" onClick={onCancel}>Cancel</button><button className="employee-button employee-button--primary" type="submit" disabled={busy}>{busy ? 'Saving…' : isCreate ? 'Create employee' : 'Save changes'}</button></div>
  </form>
}

function DetailView({ employee, offices, canResetFace, canResetPassword, canAssignOffices, onAssignOffices, onResetFace, onResetPassword, onEdit, onClose }) {
  const [balanceState, setBalanceState] = useState({ loading: true, data: null, note: '' })
  const [historyState, setHistoryState] = useState({ loading: true, items: [], note: '' })

  useEffect(() => {
    let cancelled = false
    leaveApi.employeeBalance(employee.id)
      .then((data) => { if (!cancelled) setBalanceState({ loading: false, data, note: '' }) })
      .catch((error) => { if (!cancelled) setBalanceState({ loading: false, data: null, note: getApiErrorMessage(error) }) })
    employeesApi.employmentTypeHistory(employee.id)
      .then((items) => { if (!cancelled) setHistoryState({ loading: false, items: items || [], note: '' }) })
      .catch((error) => { if (!cancelled) setHistoryState({ loading: false, items: [], note: getApiErrorMessage(error) }) })
    return () => { cancelled = true }
  }, [employee.id])

  const officeName = offices.find((office) => String(office.id) === String(employee.office_id))?.office_name
  const empTypeMeta = employmentTypeMeta(employee.employment_type)
  const fields = [
    ['Employee ID', employee.employee_code],
    ['Email', employee.email],
    ['Mobile number', employee.mobile_number],
    ['Department', employee.department],
    ['Designation', employee.designation],
    ['Date of joining', dateLabel(employee.date_of_joining)],
    ['Assigned office', officeName || (employee.office_id ? `Office ${employee.office_id}` : 'Not assigned')],
    ['System role', employee.role?.replace('_', ' ')],
    ['Employment type', empTypeMeta ? empTypeMeta.label.toUpperCase() : 'Not set'],
    ['Monthly leave entitlement', formatEntitlement(employee.employment_type, employee.monthly_leave_entitlement)],
  ]
  return <div className="employee-detail">
    <div className="employee-modal-header"><div><span className="employee-eyebrow">EMPLOYEE PROFILE</span><h2>{employee.full_name}</h2><p>{employee.employee_code}</p></div><button className="employee-icon-button" type="button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
    <div className="employee-detail-badges">
      <span className={`employee-status employee-status--${employee.employment_status?.toLowerCase()}`}><i />{employee.employment_status}</span>
      {empTypeMeta && <span className={`employment-type-badge employment-type-badge--${employee.employment_type.toLowerCase()}`}>{empTypeMeta.label} · {empTypeMeta.entitlement}/mo</span>}
    </div>
    <div className="employee-detail-grid">{fields.map(([label, value]) => <div key={label}><span>{label}</span><strong>{value || '—'}</strong></div>)}<div><span>Face enrollment</span><strong>{employee.face_enrollment_status || 'NOT_ENROLLED'}</strong></div></div>

    <div className="employee-subsection">
      <div className="employee-subsection-header"><h3>Monthly leave balance</h3>{balanceState.data?.month && <span>{balanceState.data.month} · Asia/Kolkata</span>}</div>
      {balanceState.loading ? <p className="employee-subsection-note">Loading leave balance…</p> : balanceState.data ? (
        <div className="employee-leave-metrics">
          <div><span>Entitlement</span><strong>{balanceState.data.monthly_entitlement}</strong></div>
          <div><span>Paid used</span><strong>{balanceState.data.approved_paid_leave_used}</strong></div>
          <div><span>Pending</span><strong>{balanceState.data.pending_leave_days}</strong></div>
          <div><span>Available</span><strong>{balanceState.data.available_balance}</strong></div>
          <div><span>Unpaid used</span><strong>{balanceState.data.unpaid_leave_used}</strong></div>
        </div>
      ) : <p className="employee-subsection-note">{balanceState.note || 'Leave balance is not available yet.'}</p>}
    </div>

    <div className="employee-subsection">
      <div className="employee-subsection-header"><h3>Employment type history</h3><span>Effective-dated audit trail</span></div>
      {historyState.loading ? <p className="employee-subsection-note">Loading history…</p> : historyState.note ? (
        <p className="employee-subsection-note">{historyState.note}</p>
      ) : !historyState.items.length ? (
        <p className="employee-subsection-note">No employment type changes recorded yet.</p>
      ) : (
        <ul className="employee-history-list">
          {historyState.items.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.previous_employment_type ? `${item.previous_employment_type} → ${item.new_employment_type}` : `${item.new_employment_type} (Initial)`}</strong>
                <span>Effective {dateLabel(item.effective_date)} · {item.monthly_leave_entitlement} {item.monthly_leave_entitlement === 1 ? 'day' : 'days'}/mo</span>
                {item.reason && <small>{item.reason}</small>}
              </div>
              <div className="employee-history-meta">
                <span>{item.changed_by_name}{item.changed_by_role ? ` (${item.changed_by_role.replace('_', ' ')})` : ''}</span>
                <small>{dateTimeLabel(item.created_at)}</small>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>

    {canAssignOffices && <fieldset className="employee-office-assignment"><legend>Admin office access</legend>{offices.map((office) => <label key={office.id}><input type="checkbox" checked={(employee.admin_office_ids || []).includes(String(office.id))} onChange={(event) => { const current = employee.admin_office_ids || []; onAssignOffices(employee, event.target.checked ? [...current, String(office.id)] : current.filter((id) => id !== String(office.id))) }} />{office.office_name}</label>)}</fieldset>}
    <div className="employee-detail-footer"><span>Created {dateLabel(employee.created_at)}</span>{canResetPassword && <button className="employee-button employee-button--quiet" onClick={onResetPassword}>Generate temporary password</button>}{canResetFace && employee.face_enrollment_status === 'ENROLLED' && <button className="face-reset-button" onClick={onResetFace}>Reset face enrollment</button>}<button className="employee-button employee-button--primary" onClick={onEdit}><Edit3 size={15} /> Edit employee</button></div>
  </div>
}

export default function EmployeesPage() {
  const { admin } = useAuth()
  const [employees, setEmployees] = useState([])
  const [offices, setOffices] = useState([])
  const [departments, setDepartments] = useState([])
  const [page, setPage] = useState(1)
  const [limit] = useState(10)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('')
  const [status, setStatus] = useState('')
  const [pagination, setPagination] = useState({ page: 1, total_pages: 1, total: 0 })
  const [refreshKey, setRefreshKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modal, setModal] = useState(null)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState(null)

  useEffect(() => { const timer = setTimeout(() => { setSearch(searchInput.trim()); setPage(1) }, 300); return () => clearTimeout(timer) }, [searchInput])
  useEffect(() => { officesApi.list().then(setOffices).catch(() => setOffices([])) }, [])
  useEffect(() => {
    let cancelled = false
    employeesApi.list({ page, limit, search, department, status }).then((result) => {
      if (cancelled) return
      setError('')
      setEmployees(result.employees)
      setPagination(result.pagination)
      setDepartments(result.filters?.departments || [])
    }).catch((requestError) => { if (!cancelled) setError(getApiErrorMessage(requestError)) }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [page, limit, search, department, status, refreshKey])

  const visibleCount = useMemo(() => pagination.total, [pagination.total])
  function openCreate() { setFormError(''); setModal({ mode: 'create' }) }
  async function saveEmployee(data, employmentTypeChange = null) {
    setBusy(true); setFormError('')
    try {
      if (modal.mode === 'create') {
        const result = await employeesApi.create(data)
        setNotice({ type: 'success', message: `${result.employee.full_name} was added successfully.`, employeeCode: result.employee.employee_code, temporaryPassword: result.temporary_password })
        setModal(null); setPage(1); setSearch(''); setSearchInput(''); setDepartment(''); setStatus(''); setRefreshKey((key) => key + 1)
      } else {
        const updated = await employeesApi.update(modal.employee.id, data)
        let finalEmployee = updated
        if (employmentTypeChange) {
          const changed = await employeesApi.changeEmploymentType(modal.employee.id, employmentTypeChange)
          finalEmployee = changed.employee
        }
        setNotice({
          type: 'success',
          message: employmentTypeChange
            ? `${finalEmployee.full_name}’s details and employment type (${employmentTypeChange.employment_type}, effective ${dateLabel(employmentTypeChange.effective_date)}) were updated.`
            : `${finalEmployee.full_name}’s details were updated.`,
        })
        setModal(null)
      }
      await reload()
    } catch (requestError) { setFormError(getApiErrorMessage(requestError)) }
    finally { setBusy(false) }
  }
  function reload() { setLoading(true); setRefreshKey((key) => key + 1) }
  async function showDetails(employee) {
    setModal({ mode: 'detail', employee })
    try { const complete = await employeesApi.get(employee.id); setModal((current) => current?.mode === 'detail' ? { ...current, employee: complete } : current) }
    catch (requestError) { setNotice({ type: 'error', message: getApiErrorMessage(requestError) }) }
  }
  async function assignOffices(employee, officeIds) {
    setBusy(true)
    try {
      await employeesApi.setAdminOffices(employee.id, officeIds)
      setModal((current) => current?.mode === 'detail' ? { ...current, employee: { ...current.employee, admin_office_ids: officeIds } } : current)
      setNotice({ type: 'success', message: `Office access updated for ${employee.full_name}.` })
    } catch (requestError) { setNotice({ type: 'error', message: getApiErrorMessage(requestError) }) }
    finally { setBusy(false) }
  }
  async function toggleStatus(employee) {
    setBusy(true)
    try {
      await employeesApi.setStatus(employee.id, employee.employment_status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE')
      setNotice({ type: 'success', message: `${employee.full_name} was ${employee.employment_status === 'ACTIVE' ? 'deactivated' : 'activated'}.` })
      await reload()
    } catch (requestError) { setNotice({ type: 'error', message: getApiErrorMessage(requestError) }) }
    finally { setBusy(false) }
  }
  async function resetFace(employee) {
    if (!window.confirm(`Reset face enrollment for ${employee.full_name}? CompreFace samples will be deleted.`)) return
    setBusy(true)
    try {
      await employeesApi.resetFaceEnrollment(employee.id)
      const complete = await employeesApi.get(employee.id)
      setModal((current) => current?.mode === 'detail' ? { ...current, employee: complete } : current)
      setNotice({ type: 'success', message: `${employee.full_name} face enrollment was reset.` })
      await reload()
    } catch (requestError) { setNotice({ type: 'error', message: getApiErrorMessage(requestError) }) }
    finally { setBusy(false) }
  }

  async function resetEmployeePassword(employee) {
    if (!window.confirm(`Generate a new temporary password for ${employee.full_name}? Their current employee sessions will be revoked.`)) return
    setBusy(true)
    try {
      const result = await employeesApi.setPassword(employee.id)
      setNotice({ type: 'success', message: `A temporary password was generated for ${employee.full_name}.`, employeeCode: result.employee_code, temporaryPassword: result.temporary_password })
      setModal(null)
    } catch (requestError) { setNotice({ type: 'error', message: getApiErrorMessage(requestError) }) }
    finally { setBusy(false) }
  }

  async function deleteEmployee(employee) {
    const firstConfirmed = window.confirm(`Permanently delete ${employee.full_name} (${employee.employee_code})?\n\nThis deletion is permanent. Employee login, attendance history, enrollment consent, face enrollment, and related employee records will be removed.`)
    if (!firstConfirmed) return
    const typedEmployeeId = window.prompt(`Confirm permanent deletion of ${employee.full_name}.\n\nType Employee ID ${employee.employee_code} to continue.`)
    if (typedEmployeeId !== employee.employee_code) {
      if (typedEmployeeId !== null) setNotice({ type: 'error', message: 'Employee ID did not match. Nothing was deleted.' })
      return
    }
    setBusy(true)
    try {
      await employeesApi.remove(employee.id)
      setModal(null)
      setNotice({ type: 'success', message: `${employee.full_name} (${employee.employee_code}) was permanently deleted.` })
      if (employees.length === 1 && page > 1) setPage((value) => value - 1)
      await reload()
    } catch (requestError) { setNotice({ type: 'error', message: getApiErrorMessage(requestError) }) }
    finally { setBusy(false) }
  }

  return <section className="employees-page">
    <div className="employees-heading"><div><div className="employee-page-breadcrumb">Workspace <span>/</span> Employees</div><h2>Employee directory</h2><p>Manage employee profiles, access roles, and account status.</p></div><button className="employee-button employee-button--primary add-employee-button" onClick={openCreate}><Plus size={17} /> Add Employee</button></div>
    <Alert notice={notice} onClose={() => setNotice(null)} />
    <div className="employees-summary"><div className="employees-summary-icon"><Users size={19} /></div><div><strong>{visibleCount}</strong><span>employee records</span></div><button className="employee-refresh" onClick={() => reload()} aria-label="Refresh employee list"><RefreshCw size={15} /></button></div>
    <div className="employee-toolbar"><label className="employee-search"><Search size={16} /><input value={searchInput} onChange={(event) => { setLoading(true); setSearchInput(event.target.value) }} placeholder="Search by name, employee ID, or email" /></label><label className="employee-filter"><span>Department</span><select value={department} onChange={(event) => { setLoading(true); setDepartment(event.target.value); setPage(1) }}><option value="">All departments</option>{departments.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label className="employee-filter"><span>Status</span><select value={status} onChange={(event) => { setLoading(true); setStatus(event.target.value); setPage(1) }}><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></label></div>
    <div className="employee-table-card"><div className="employee-table-wrap"><table className="employee-table"><thead><tr><th>Employee</th><th>Employee ID</th><th>Department / designation</th><th>Office</th><th>Employment type</th><th>Status</th><th>Face enrollment</th><th>Actions</th></tr></thead><tbody>
      {loading ? <tr><td className="employee-table-state" colSpan="8">Loading employees…</td></tr> : error ? <tr><td className="employee-table-state employee-table-error" colSpan="8">{error}</td></tr> : !employees.length ? <tr><td className="employee-table-state" colSpan="8">No employees match these filters.</td></tr> : employees.map((employee) => {
        const office = offices.find((item) => String(item.id) === String(employee.office_id))?.office_name
        const initials = employee.full_name.split(/\s+/).slice(0, 2).map((name) => name[0]).join('').toUpperCase()
        const typeMeta = employmentTypeMeta(employee.employment_type)
        return <tr key={employee.id}>
          <td><button className="employee-person-cell" onClick={() => showDetails(employee)}><span className="employee-avatar">{initials}</span><span><strong>{employee.full_name}</strong><small>{employee.email}</small></span></button></td>
          <td><span className="employee-code">{employee.employee_code}</span></td>
          <td><span className="employee-department-cell"><strong>{employee.department || '—'}</strong><small>{employee.designation || '—'}</small></span></td>
          <td>{office || (employee.office_id ? `Office ${employee.office_id}` : '—')}</td>
          <td>{typeMeta ? <span className={`employment-type-badge employment-type-badge--${employee.employment_type.toLowerCase()}`}>{typeMeta.label} · {employee.monthly_leave_entitlement ?? typeMeta.entitlement}/mo</span> : '—'}</td>
          <td><span className={`employee-status employee-status--${employee.employment_status.toLowerCase()}`}><i />{employee.employment_status === 'ACTIVE' ? 'Active' : 'Inactive'}</span></td>
          <td><span className="face-status">{(employee.face_enrollment_status || 'NOT_ENROLLED').replaceAll('_', ' ').toLowerCase()}</span></td>
          <td><div className="employee-row-actions"><button title="View details" aria-label={`View ${employee.full_name}`} onClick={() => showDetails(employee)}><Eye size={15} /></button><button title="Edit employee" aria-label={`Edit ${employee.full_name}`} onClick={() => { setFormError(''); setModal({ mode: 'edit', employee }) }}><Edit3 size={15} /></button><button title={employee.employment_status === 'ACTIVE' ? 'Deactivate' : 'Activate'} disabled={busy} onClick={() => toggleStatus(employee)}>{employee.employment_status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</button>{employee.role === 'EMPLOYEE' && ['SUPER_ADMIN', 'ADMIN'].includes(admin?.role) && <button className="employee-delete-action" title="Delete employee permanently" aria-label={`Delete ${employee.full_name} permanently`} disabled={busy} onClick={() => deleteEmployee(employee)}><Trash2 size={15} /></button>}</div></td>
        </tr>
      })}
    </tbody></table></div>
    <div className="employee-pagination"><span>Showing {pagination.total ? (page - 1) * limit + 1 : 0}â€“{Math.min(page * limit, pagination.total)} of {pagination.total}</span><div><button disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage((value) => value - 1) }} aria-label="Previous page"><ChevronLeft size={16} /></button><span>Page {page} of {Math.max(1, pagination.total_pages)}</span><button disabled={page >= pagination.total_pages || loading} onClick={() => { setLoading(true); setPage((value) => value + 1) }} aria-label="Next page"><ChevronRight size={16} /></button></div></div>
    </div>
    {modal && <div className="employee-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null) }}><div className="employee-modal" role="dialog" aria-modal="true" aria-label={modal.mode === 'detail' ? 'Employee details' : modal.mode === 'create' ? 'Add employee' : 'Edit employee'}>{modal.mode === 'detail' ? <DetailView employee={modal.employee} offices={offices} canResetFace={admin?.role === 'SUPER_ADMIN' && !busy} canAssignOffices={admin?.role === 'SUPER_ADMIN' && modal.employee.role === 'ADMIN'} onAssignOffices={assignOffices} canResetPassword={!busy && (admin?.role === 'SUPER_ADMIN' || (admin?.role === 'ADMIN' && modal.employee.role === 'EMPLOYEE'))} onResetFace={() => resetFace(modal.employee)} onResetPassword={() => resetEmployeePassword(modal.employee)} onClose={() => setModal(null)} onEdit={() => { setFormError(''); setModal({ mode: 'edit', employee: modal.employee }) }} /> : <EmployeeForm key={`${modal.mode}-${modal.employee?.id || 'new'}`} mode={modal.mode} employee={modal.employee} offices={offices} adminRole={admin?.role} busy={busy} error={formError} onCancel={() => setModal(null)} onSubmit={saveEmployee} />}</div></div>}
  </section>
}
