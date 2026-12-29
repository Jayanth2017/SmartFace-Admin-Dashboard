import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  Activity, CalendarDays, ChevronLeft, ChevronRight, CircleHelp, LayoutDashboard, Coins,
  LogOut, MapPinned, Menu, Settings2, ShieldCheck, Users, X,
} from 'lucide-react'
import Brand from './Brand'
import { useAuth } from '../auth/useAuth'

const primaryItems = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard },
  { label: 'Employees', path: '/employees', icon: Users },
  { label: 'Attendance', path: '/attendance', icon: CalendarDays },
  { label: 'Live Tracking', path: '/live-tracking', icon: MapPinned, live: true },
  { label: 'Leave Management', path: '/leave-management', icon: ShieldCheck },
  { label: 'Shifts & Schedules', path: '/shifts', icon: Activity },
  { label: 'Weekly Holidays', path: '/weekly-holidays', icon: CalendarDays },
  { label: 'Company Holidays', path: '/company-holidays', icon: CalendarDays },
  { label: 'Comp-Off', path: '/comp-off', icon: Coins },
  { label: 'Offices & Locations', path: '/offices', icon: MapPinned },
  { label: 'Reports', path: '/reports', icon: Activity },
  { label: 'Settings', path: '/settings', icon: Settings2 },
]

export default function Sidebar() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const navigate = useNavigate()
  const { admin, logout } = useAuth()
  const items = admin?.role === 'SUPER_ADMIN' ? primaryItems : primaryItems.filter(({ path }) => !['/offices', '/settings'].includes(path))

  return <>
    <button className="mobile-menu-button" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={20} /></button>
    <div className={`sidebar-backdrop ${mobileOpen ? 'is-visible' : ''}`} onClick={() => setMobileOpen(false)} />
    <aside className={`sidebar ${collapsed ? 'sidebar--collapsed' : ''} ${mobileOpen ? 'sidebar--open' : ''}`}>
      <div className="sidebar-brand-row"><Brand compact={collapsed} /><button className="sidebar-collapse" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}</button><button className="sidebar-close" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X size={18} /></button></div>
      <div className="workspace-pill"><span className="workspace-avatar">N</span><span className="workspace-copy"><strong>Northstar Inc.</strong><small>Workspace</small></span><ChevronRight size={15} /></div>
      <div className="nav-label">WORKSPACE</div>
      <nav className="side-nav" aria-label="Main navigation">
        {items.map(({ label, path, icon: Icon, badge, live }) => <NavLink key={path} to={path} end={path === '/'} title={collapsed ? label : undefined} onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}>
          <Icon size={18} strokeWidth={1.8} /><span className="nav-link-label">{label}</span>{live && <span className="live-dot" />}{badge && <span className="nav-badge">{badge}</span>}
        </NavLink>)}
      </nav>
      <div className="sidebar-spacer" />
      <div className="sidebar-help"><span className="help-icon"><CircleHelp size={17} /></span><div className="help-copy"><strong>Need a hand?</strong><small>Visit our help center</small></div><ChevronRight size={15} /></div>
      <button className="nav-link logout-link" title={collapsed ? 'Log out' : undefined} onClick={() => { logout(); navigate('/login') }}><LogOut size={18} strokeWidth={1.8} /><span className="nav-link-label">Log out</span></button>
      <div className="sidebar-footer">© 2025 SmartFace <span>v1.4.0</span></div>
    </aside>
  </>
}
