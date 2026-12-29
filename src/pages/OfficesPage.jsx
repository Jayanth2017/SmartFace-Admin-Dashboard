import { useCallback, useEffect, useMemo, useState } from 'react'
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Building2, Check, ChevronDown, CircleHelp, Edit3, MapPin, Plus, Search, Trash2, X } from 'lucide-react'
import { getApiErrorMessage, officesApi } from '../services/api'
import './OfficesPage.css'

const centerDefault = [20.5937, 78.9629]
const emptyOffice = { office_name: '', office_code: '', address: '', latitude: null, longitude: null, geofence_radius_m: 10, status: 'ACTIVE', description: '' }
const presets = [10, 25, 50, 100]
const markerIcon = L.divIcon({ className: 'office-map-pin', html: '<span></span>', iconSize: [26, 26], iconAnchor: [13, 25] })
const number = (value, digits = 6) => Number(value).toFixed(digits)

function Recenter({ position }) { const map = useMap(); useEffect(() => { map.setView(position, Math.max(map.getZoom(), 15)) }, [map, position]); return null }
function ClickPicker({ onPick }) { useMapEvents({ click(event) { onPick(event.latlng.lat, event.latlng.lng) } }); return null }

function OfficeMap({ office, interactive = false, onMove, className = '' }) {
  const hasCoordinates = office.latitude !== null && office.latitude !== '' && office.latitude !== undefined && office.longitude !== null && office.longitude !== '' && office.longitude !== undefined && Number.isFinite(Number(office.latitude)) && Number.isFinite(Number(office.longitude))
  const position = hasCoordinates ? [Number(office.latitude), Number(office.longitude)] : centerDefault
  return <MapContainer className={`office-map ${className}`} center={position} zoom={interactive ? 15 : 13} scrollWheelZoom={interactive} zoomControl attributionControl>
    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
    {interactive && <><ClickPicker onPick={onMove} />{hasCoordinates && <Recenter position={position} />}</>}
    {hasCoordinates && <><Circle center={position} radius={Number(office.geofence_radius_m) || 10} pathOptions={{ color: '#2d8068', weight: interactive ? 2 : 1, fillColor: '#55a98b', fillOpacity: interactive ? 0.18 : 0.13 }} />
    <Marker position={position} icon={markerIcon} draggable={interactive} eventHandlers={interactive ? { dragend(event) { const point = event.target.getLatLng(); onMove(point.lat, point.lng) } } : undefined} /></>}
  </MapContainer>
}

function toOfficeForm(office) {
  if (!office) return { ...emptyOffice }
  return {
    office_name: office.office_name ?? '',
    office_code: office.office_code ?? '',
    address: office.address ?? '',
    latitude: office.latitude == null || office.latitude === '' ? null : Number(office.latitude),
    longitude: office.longitude == null || office.longitude === '' ? null : Number(office.longitude),
    geofence_radius_m: office.geofence_radius_m == null || office.geofence_radius_m === '' ? 10 : Number(office.geofence_radius_m),
    status: office.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    description: office.description ?? '',
  }
}

function OfficeEditor({ initial, busy, onClose, onSave }) {
  const [form, setForm] = useState(() => toOfficeForm(initial))
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState([])
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState('')
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))
  const move = (latitude, longitude) => setForm((current) => ({ ...current, latitude: Number(latitude.toFixed(7)), longitude: Number(longitude.toFixed(7)) }))
  async function searchAddress() {
    setSearching(true); setError(''); setMatches([])
    try { const results = await officesApi.geocode(query.trim()); setMatches(results); if (!results.length) setError('No address matches found. You can select the location on the map.') }
    catch (requestError) { setError(getApiErrorMessage(requestError)) } finally { setSearching(false) }
  }
  async function submit(event) {
    event.preventDefault(); setError('')
    const data = {
      office_name: String(form.office_name ?? '').trim(),
      office_code: String(form.office_code ?? '').trim().toUpperCase(),
      address: String(form.address ?? '').trim(),
      latitude: Number(form.latitude),
      longitude: Number(form.longitude),
      geofence_radius_m: Number(form.geofence_radius_m),
      status: form.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      description: String(form.description ?? '').trim() || null,
    }
    if (!data.office_name || data.office_name.length > 160) {
      setError('Office name is required and must be at most 160 characters.'); return
    }
    if (!/^[A-Z0-9][A-Z0-9_-]{1,63}$/.test(data.office_code)) {
      setError('Office code must be 2–64 characters using letters, numbers, hyphens, or underscores.'); return
    }
    if (!data.address || data.address.length > 500) {
      setError('Full address is required and must be at most 500 characters.'); return
    }
    if (form.latitude == null || form.latitude === '' || form.longitude == null || form.longitude === '' || !Number.isFinite(data.latitude) || data.latitude < -90 || data.latitude > 90 || !Number.isFinite(data.longitude) || data.longitude < -180 || data.longitude > 180) {
      setError('Select valid map coordinates (latitude -90 to 90, longitude -180 to 180).'); return
    }
    if (!Number.isFinite(data.geofence_radius_m) || data.geofence_radius_m < 1 || data.geofence_radius_m > 100000) {
      setError('Geofence radius must be between 1 and 100,000 metres.'); return
    }
    if (data.description && data.description.length > 1000) {
      setError('Description must be at most 1,000 characters.'); return
    }
    try { await onSave(data) } catch (requestError) { setError(getApiErrorMessage(requestError)) }
  }
  return <div className="office-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose() }}><section className="office-editor" role="dialog" aria-modal="true" aria-label={initial ? 'Edit office' : 'Add office'}>
    <header className="office-editor-head"><div><span>OFFICE LOCATION</span><h2>{initial ? 'Edit office' : 'Add office'}</h2><p>Set the address and permitted attendance area.</p></div><button className="office-icon-button" type="button" onClick={onClose} aria-label="Close" disabled={busy}><X size={18} /></button></header>
    <form onSubmit={submit}>
      <div className="office-editor-grid"><div className="office-fields">
        <label>Office name<input value={form.office_name} onChange={set('office_name')} maxLength={160} placeholder="e.g. Central Office" required /></label>
        <label>Office code<input value={form.office_code} onChange={set('office_code')} maxLength={64} placeholder="e.g. CENTRAL-01" required /></label>
        <label className="office-wide">Full address<input value={form.address} onChange={set('address')} maxLength={500} placeholder="Street, city, region, postal code" required /></label>
        <div className="office-search office-wide"><label htmlFor="office-address-search">Find address on map</label><div><input id="office-address-search" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={200} placeholder="Search a street or place" /><button type="button" onClick={searchAddress} disabled={searching || query.trim().length < 3}><Search size={15} />{searching ? 'Searching' : 'Search'}</button></div></div>
        {matches.length > 0 && <div className="office-geocode-results office-wide" role="listbox" aria-label="Address search results">{matches.map((item, index) => <button key={`${item.latitude}-${item.longitude}-${index}`} type="button" onClick={() => { move(item.latitude, item.longitude); setForm((current) => ({ ...current, address: item.display_name })); setMatches([]) }}><MapPin size={15} />{item.display_name}</button>)}</div>}
        <div className="office-wide"><OfficeMap office={form} interactive onMove={move} className="office-editor-map" /><small className="office-map-hint">Click the map or drag the marker to choose the office. The shaded circle shows the permitted attendance area.</small></div>
        <div className="office-coordinates office-wide"><span><MapPin size={15} /> Selected coordinates</span><strong>{form.latitude == null || form.longitude == null ? 'Choose a point on the map' : `${number(form.latitude)}, ${number(form.longitude)}`}</strong></div>
        <label>Latitude<input type="number" step="any" min="-90" max="90" value={form.latitude ?? ''} onChange={(event) => set('latitude')(event)} /></label>
        <label>Longitude<input type="number" step="any" min="-180" max="180" value={form.longitude ?? ''} onChange={(event) => set('longitude')(event)} /></label>
        <fieldset className="office-radius office-wide"><legend>Geofence radius <strong>{form.geofence_radius_m} m</strong></legend><div className="office-radius-controls">{presets.map((radius) => <button className={Number(form.geofence_radius_m) === radius ? 'selected' : ''} key={radius} type="button" onClick={() => setForm((current) => ({ ...current, geofence_radius_m: radius }))}>{radius} m</button>)}<label>Custom<input type="number" min="1" max="100000" step="any" value={form.geofence_radius_m} onChange={(event) => set('geofence_radius_m')(event)} />m</label></div></fieldset>
        <label>Status<select value={form.status} onChange={set('status')}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></label>
        <label>Description <span>(optional)</span><textarea value={form.description} onChange={set('description')} maxLength={1000} rows="3" placeholder="Additional location details" /></label>
      </div></div>
      {error && <div className="office-form-error" role="alert">{error}</div>}
      <footer className="office-editor-actions"><button type="button" className="office-button quiet" onClick={onClose} disabled={busy}>Cancel</button><button type="submit" className="office-button primary" disabled={busy}>{busy ? 'Saving…' : initial ? 'Save changes' : 'Create office'}</button></footer>
    </form>
  </section></div>
}

export default function OfficesPage() {
  const [offices, setOffices] = useState([])
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState(null)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const load = useCallback(async () => { setLoading(true); try { setOffices(await officesApi.list({ search: query.trim() || undefined, status: status || undefined })); setError('') } catch (e) { setError(getApiErrorMessage(e)) } finally { setLoading(false) } }, [query, status])
  useEffect(() => { const timer = setTimeout(load, 180); return () => clearTimeout(timer) }, [load])
  const activeCount = useMemo(() => offices.filter((office) => office.status === 'ACTIVE').length, [offices])
  async function save(data) { setBusy(true); try { if (modal.office) await officesApi.update(modal.office.id, data); else await officesApi.create(data); setNotice(modal.office ? 'Office details updated.' : 'Office created successfully.'); setModal(null); await load() } finally { setBusy(false) } }
  async function toggle(office) { setBusy(true); try { await officesApi.setStatus(office.id, office.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'); setNotice(`${office.office_name} is now ${office.status === 'ACTIVE' ? 'inactive' : 'active'}.`); await load() } catch (e) { setError(getApiErrorMessage(e)) } finally { setBusy(false) } }
  async function remove(office) { if (!confirmDelete) { setConfirmDelete(true); return } setBusy(true); try { await officesApi.remove(office.id); setNotice(`${office.office_name} was deleted.`); setModal(null); setConfirmDelete(false); await load() } catch (e) { setError(getApiErrorMessage(e)); setConfirmDelete(false) } finally { setBusy(false) } }
  return <main className="office-page"><div className="office-page-heading"><div><span className="office-eyebrow">WORKPLACE SETUP</span><h1>Offices &amp; locations</h1><p>Manage office locations and the areas where employees can record attendance.</p></div><button className="office-button primary" onClick={() => { setNotice(''); setModal({ office: null }) }}><Plus size={17} /> Add Office</button></div>
    <div className="office-summary"><div className="office-summary-icon"><Building2 size={20} /></div><div><strong>{offices.length}</strong><span>{status ? `${status.toLowerCase()} offices shown` : 'offices shown'}</span></div><i /> <div><strong>{activeCount}</strong><span>active offices</span></div></div>
    {notice && <div className="office-notice" role="status"><Check size={16} />{notice}<button type="button" onClick={() => setNotice('')} aria-label="Dismiss notification"><X size={15} /></button></div>}
    {error && <div className="office-error" role="alert">{error}<button onClick={() => setError('')} aria-label="Dismiss error"><X size={15} /></button></div>}
    <section className="office-directory"><div className="office-directory-head"><div><h2>Office directory</h2><p>Each office has its own GPS boundary.</p></div><div className="office-filters"><label className="office-filter-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search offices" /></label><label className="office-filter-status"><span className="sr-only">Filter office status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select><ChevronDown size={14} /></label></div></div>
      {loading ? <div className="office-empty">Loading offices…</div> : offices.length === 0 ? <div className="office-empty"><Building2 size={24} /><strong>No offices found</strong><span>Create an office to configure its attendance boundary.</span><button className="office-button primary" onClick={() => setModal({ office: null })}><Plus size={15} /> Add Office</button></div> : <div className="office-cards">{offices.map((office) => <article className="office-card" key={office.id}><OfficeMap office={office} /><div className="office-card-body"><div className="office-card-title"><div><span className="office-code">{office.office_code}</span><h3>{office.office_name}</h3></div><span className={`office-status ${office.status.toLowerCase()}`}><i />{office.status === 'ACTIVE' ? 'Active' : 'Inactive'}</span></div><p className="office-address"><MapPin size={15} />{office.address}</p><div className="office-card-stats"><span><CircleHelp size={14} />{Number(office.geofence_radius_m)} m radius</span><span><Building2 size={14} />{Number(office.employee_count) || 0} employees</span></div><div className="office-card-coordinates">{office.latitude == null || office.longitude == null ? 'Location not set' : `${number(office.latitude)}, ${number(office.longitude)}`}</div><div className="office-card-actions"><button onClick={() => { setConfirmDelete(false); setModal({ office, view: true }) }}>View</button><button onClick={() => { setConfirmDelete(false); setModal({ office }) }}><Edit3 size={14} /> Edit</button><button onClick={() => toggle(office)} disabled={busy}>{office.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</button><button className="delete" onClick={() => { setConfirmDelete(false); setModal({ office, deleting: true }) }}><Trash2 size={14} /> Delete</button></div></div></article>)}</div>}
    </section>
    {modal && (modal.view ? <div className="office-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null) }}><section className="office-view-modal" role="dialog" aria-modal="true"><button className="office-icon-button office-view-close" onClick={() => setModal(null)} aria-label="Close"><X size={18} /></button><OfficeMap office={modal.office} className="office-view-map" /><div><span className="office-code">{modal.office.office_code}</span><h2>{modal.office.office_name}</h2><p>{modal.office.address}</p><strong>{Number(modal.office.geofence_radius_m)} m permitted attendance radius</strong><small>{modal.office.latitude == null || modal.office.longitude == null ? 'Location not set' : `GPS ${number(modal.office.latitude)}, ${number(modal.office.longitude)}`}</small><button className="office-button primary" onClick={() => setModal({ office: modal.office })}><Edit3 size={15} /> Edit office</button></div></section></div> : modal.deleting ? <div className="office-modal-backdrop" role="presentation"><section className="office-delete-modal" role="alertdialog" aria-modal="true" aria-labelledby="office-delete-title"><button className="office-icon-button office-view-close" onClick={() => { setModal(null); setConfirmDelete(false) }} aria-label="Close"><X size={18} /></button><div className="office-delete-icon"><Trash2 size={20} /></div><h2 id="office-delete-title">Permanently delete office?</h2><p><strong>{modal.office.office_name}</strong> ({modal.office.office_code}) will be permanently deleted. Historical attendance is preserved, and deletion is blocked while employees or attendance records reference this office.</p>{confirmDelete && <div className="office-delete-confirm">This is permanent. Press “Delete permanently” to confirm a second time.</div>}<footer><button className="office-button quiet" onClick={() => { setModal(null); setConfirmDelete(false) }}>Cancel</button><button className="office-button danger" disabled={busy} onClick={() => remove(modal.office)}>{busy ? 'Deleting…' : confirmDelete ? 'Delete permanently' : 'Continue'}</button></footer></section></div> : <OfficeEditor key={modal.office?.id || 'new'} initial={modal.office} busy={busy} onClose={() => setModal(null)} onSave={save} />)}
  </main>
}
