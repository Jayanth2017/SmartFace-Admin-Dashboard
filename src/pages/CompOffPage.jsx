import { useEffect, useState } from 'react'
import { ArrowDownToLine, Check, CircleAlert, Clock3, RefreshCw, SlidersHorizontal, X } from 'lucide-react'
import { compOffApi, getApiErrorMessage, weeklyHolidayApi } from '../services/api'

export default function CompOffPage() {
  const [offices, setOffices] = useState([])
  const [officeId, setOfficeId] = useState('')
  const [filters, setFilters] = useState({ employee_id: '', designation: '' })
  const [balances, setBalances] = useState([])
  const [requests, setRequests] = useState([])
  const [transactions, setTransactions] = useState([])
  const [adjustment, setAdjustment] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => { weeklyHolidayApi.offices().then((items) => { setOffices(items); if (items[0]) setOfficeId(String(items[0].id)) }).catch((e) => setError(getApiErrorMessage(e))) }, [])
  async function load() {
    if (!officeId) return
    setBusy(true); setError('')
    const params = { office_id: officeId, employee_id: filters.employee_id || undefined, designation: filters.designation || undefined }
    try {
      const [balanceRows, pendingRows, activityRows] = await Promise.all([compOffApi.balances(params), compOffApi.requests({ ...params, status: 'PENDING' }), compOffApi.transactions(params)])
      setBalances(balanceRows); setRequests(pendingRows); setTransactions(activityRows)
    } catch (e) { setError(getApiErrorMessage(e)) } finally { setBusy(false) }
  }
  useEffect(() => { load() }, [officeId, filters.employee_id, filters.designation])

  async function decide(row, decision) {
    if (!window.confirm(`${decision === 'APPROVE' ? 'Approve' : 'Reject'} this ${row.transaction_type === 'EARNED' ? 'earned credit' : 'Comp-Off request'}?`)) return
    try { await compOffApi.decide(row.request_group, decision); setNotice(`Request ${decision.toLowerCase()}d.`); await load() } catch (e) { setError(getApiErrorMessage(e)) }
  }
  async function saveAdjustment(event) {
    event.preventDefault()
    try { await compOffApi.adjust(adjustment.employee_id, Number(adjustment.days), adjustment.reason); setAdjustment(null); setNotice('Balance adjustment recorded in the ledger.'); await load() } catch (e) { setError(getApiErrorMessage(e)) }
  }

  const totals = balances.reduce((sum, row) => ({ available: sum.available + Number(row.available || 0), pending: sum.pending + Number(row.pending_use || 0) + Number(row.earned_pending || 0) }), { available: 0, pending: 0 })
  return <section className="comp-off-page">
    <div className="attendance-heading"><div><span className="employee-page-breadcrumb">Workspace <span>/</span> Comp-Off</span><h2>Comp-Off management</h2><p>Review verified weekly-off credits, approve usage and keep an auditable balance ledger.</p></div><button className="employee-button employee-button--quiet" onClick={load}><RefreshCw size={15} /> Refresh</button></div>
    {error && <div className="attendance-error" role="alert"><CircleAlert size={16} />{error}</div>}{notice && <div className="weekly-holiday-notice">{notice}<button onClick={() => setNotice('')}>Dismiss</button></div>}
    <div className="comp-off-summary"><article><span>Available balance</span><strong>{totals.available.toFixed(2)} <small>days</small></strong><p>Across employees in the selected office</p></article><article><span>Awaiting review</span><strong>{requests.length}</strong><p>Credits and usage requests</p></article><article><span>Reserved for requests</span><strong>{totals.pending.toFixed(2)} <small>days</small></strong><p>Pending use and credit approval</p></article></div>
    <div className="comp-off-filters"><label>Office<select value={officeId} onChange={(e) => setOfficeId(e.target.value)}>{offices.map((office) => <option key={office.id} value={office.id}>{office.office_name}</option>)}</select></label><label>Employee ID<input value={filters.employee_id} onChange={(e) => setFilters({ ...filters, employee_id: e.target.value })} placeholder="Filter employee" /></label><label>Designation<input value={filters.designation} onChange={(e) => setFilters({ ...filters, designation: e.target.value })} placeholder="Filter designation" /></label><span><SlidersHorizontal size={15} /> Office-scoped view</span></div>
    <section className="comp-off-panel"><header><div><h3>Employee balances</h3><p>Adjustments require a reason and cannot make a balance negative.</p></div></header><div className="attendance-table-wrap"><table className="attendance-table"><thead><tr><th>Employee</th><th>Designation</th><th>Available</th><th>Pending use</th><th>Pending earned</th><th>Action</th></tr></thead><tbody>{busy ? <tr><td colSpan="6" className="attendance-empty">Loading balances…</td></tr> : balances.length ? balances.map((row) => <tr key={row.id}><td><strong>{row.full_name}</strong><small>{row.employee_code} · {row.office_name}</small></td><td>{row.designation || '—'}</td><td><b className="comp-off-good">{Number(row.available).toFixed(2)} days</b></td><td>{Number(row.pending_use).toFixed(2)}</td><td>{Number(row.earned_pending).toFixed(2)}</td><td><button className="comp-off-action" onClick={() => setAdjustment({ employee_id: row.id, full_name: row.full_name, days: '1', reason: '' })}><SlidersHorizontal size={14} /> Adjust</button></td></tr>) : <tr><td colSpan="6" className="attendance-empty">No employee balances match these filters.</td></tr>}</tbody></table></div></section>
    <section className="comp-off-panel"><header><div><h3>Pending requests</h3><p>Credits appear only after face and GPS verified attendance on an approved weekly off.</p></div><span className="comp-off-count"><Clock3 size={14} /> {requests.length} pending</span></header><div className="attendance-table-wrap"><table className="attendance-table"><thead><tr><th>Employee</th><th>Request type</th><th>Days</th><th>Reason</th><th>Created</th><th>Review</th></tr></thead><tbody>{requests.length ? requests.map((row) => <tr key={row.request_group}><td><strong>{row.full_name}</strong><small>{row.employee_code} · {row.office_name}</small></td><td>{row.transaction_type === 'EARNED' ? 'Earned weekly-off credit' : 'Comp-Off usage'}</td><td>{Number(row.days).toFixed(2)}</td><td>{row.reason}</td><td>{new Date(row.created_at).toLocaleString()}</td><td className="comp-off-actions"><button onClick={() => decide(row, 'APPROVE')}><Check size={14} /> Approve</button><button onClick={() => decide(row, 'REJECT')}><X size={14} /> Reject</button></td></tr>) : <tr><td colSpan="6" className="attendance-empty">No pending requests.</td></tr>}</tbody></table></div></section>
    <section className="comp-off-panel"><header><div><h3>Recent ledger activity</h3><p>Earned, used, rejected and adjusted entries are retained as history.</p></div><span className="comp-off-count"><ArrowDownToLine size={14} /> {transactions.length} entries</span></header><div className="attendance-table-wrap"><table className="attendance-table"><thead><tr><th>Employee</th><th>Transaction</th><th>Days</th><th>Status</th><th>Reason</th><th>Date</th></tr></thead><tbody>{transactions.slice(0, 100).map((row) => <tr key={row.id}><td><strong>{row.full_name}</strong><small>{row.employee_code}</small></td><td>{row.transaction_type.replaceAll('_', ' ')}</td><td>{Number(row.days).toFixed(2)}</td><td><span className={`weekly-status weekly-status-${String(row.status).toLowerCase()}`}>{row.status}</span></td><td>{row.reason}</td><td>{new Date(row.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div></section>
    {adjustment && <div className="employee-modal-backdrop"><form className="employee-modal" role="dialog" aria-modal="true" onSubmit={saveAdjustment}><header className="employee-modal-header"><div><span className="employee-eyebrow">LEDGER ADJUSTMENT</span><h2>Adjust {adjustment.full_name}’s balance</h2><p>Use a negative number to remove days. Every adjustment is permanent and attributed to your account.</p></div><button type="button" className="employee-icon-button" onClick={() => setAdjustment(null)}><X size={17} /></button></header><label>Days<input type="number" required step="0.01" min="-365" max="365" value={adjustment.days} onChange={(e) => setAdjustment({ ...adjustment, days: e.target.value })} /></label><label>Reason<textarea required minLength={5} maxLength={500} value={adjustment.reason} onChange={(e) => setAdjustment({ ...adjustment, reason: e.target.value })} /></label><footer className="employee-modal-actions"><button type="button" className="employee-button employee-button--quiet" onClick={() => setAdjustment(null)}>Cancel</button><button className="employee-button employee-button--primary">Record adjustment</button></footer></form></div>}
  </section>
}
