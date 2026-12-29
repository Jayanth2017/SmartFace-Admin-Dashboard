import { useState } from 'react'
import { ChevronDown, LogOut, Search, ShieldCheck, Users } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import NotificationBell from './NotificationBell'

const titles = {
  '/': 'Dashboard',
  '/employees': 'Employees',
  '/attendance': 'Attendance',
  '/live-tracking': 'Live tracking',
  '/leave-management': 'Leave management',
  '/shifts': 'Shifts & schedules',
  '/weekly-holidays': 'Weekly holidays',
  '/company-holidays': 'Company holidays',
  '/comp-off': 'Comp-Off management',
  '/offices': 'Offices & locations',
  '/reports': 'Reports',
  '/notifications': 'Notifications',
  '/settings': 'Settings',
}

export default function Topbar() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { admin, logout } = useAuth()
  const [profileOpen, setProfileOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const title = titles[pathname] || 'Dashboard'
  const initials = (admin?.full_name || admin?.email || 'Admin')
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

  function handleSearchSubmit(event) {
    event.preventDefault()
    const q = searchTerm.trim()
    navigate(q ? `/employees?search=${encodeURIComponent(q)}` : '/employees')
  }

  return (
    <header className="topbar">
      <div className="topbar-heading">
        <div className="breadcrumb">
          <span>Workspace</span>
          <span className="breadcrumb-slash">/</span>
          <strong>{title}</strong>
        </div>
        <h1>{title}</h1>
      </div>

      <div className="topbar-actions">
        <form className="global-search" onSubmit={handleSearchSubmit}>
          <Search size={16} />
          <input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search employees..."
            aria-label="Search employees"
          />
          <kbd>↵</kbd>
        </form>

        <NotificationBell
          open={notifOpen}
          onToggle={() => { setNotifOpen((v) => !v); setProfileOpen(false) }}
          onClose={() => setNotifOpen(false)}
        />

        <span className="topbar-divider" />

        <div className="profile-wrap">
          <button
            type="button"
            className="profile-button"
            onClick={() => { setProfileOpen((v) => !v); setNotifOpen(false) }}
            aria-expanded={profileOpen}
          >
            <span className="profile-avatar">{initials}</span>
            <span className="profile-text">
              <strong>{admin?.full_name || admin?.email || 'Administrator'}</strong>
              <small>{admin?.role?.replace('_', ' ') || 'Admin'}</small>
            </span>
            <ChevronDown size={15} />
          </button>
          {profileOpen && (
            <div className="profile-menu">
              <button type="button" onClick={() => { setProfileOpen(false); navigate('/employees') }}>
                <Users size={14} /> Employees
              </button>
              <button type="button" onClick={() => { setProfileOpen(false); navigate('/leave-management') }}>
                <ShieldCheck size={14} /> Leave requests
              </button>
              <button type="button" onClick={() => { setProfileOpen(false); logout(); navigate('/login') }}>
                <LogOut size={14} className="menu-logout" /> Log out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
