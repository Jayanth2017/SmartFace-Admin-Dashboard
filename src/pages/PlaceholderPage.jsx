import { ArrowRight, Construction, Sparkles } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'

const pageDetails = {
  '/employees': ['Employees', 'Manage your people, teams, and employee records in one place.'],
  '/attendance': ['Attendance', 'Review attendance records and daily time summaries.'],
  '/live-tracking': ['Live tracking', 'See where your active field teams are throughout the day.'],
  '/leave-management': ['Leave management', 'Review requests, balances, and upcoming time away.'],
  '/shifts': ['Shifts & schedules', 'Plan team coverage and manage recurring work schedules.'],
  '/offices': ['Offices & locations', 'Manage office locations and attendance boundaries.'],
  '/reports': ['Reports', 'Explore workforce insights and export operational reports.'],
  '/settings': ['Settings', 'Manage workspace preferences and administrator access.'],
}

export default function PlaceholderPage() {
  const { pathname } = useLocation()
  const [title, description] = pageDetails[pathname] || ['Coming soon', 'This workspace area is being prepared.']
  return <div className="placeholder-page"><div className="placeholder-breadcrumb">Workspace <span>/</span> {title}</div><div className="placeholder-card"><div className="placeholder-orbit"><div className="placeholder-icon"><Construction size={27} strokeWidth={1.7} /></div><span className="sparkle sparkle-one"><Sparkles size={16} /></span><span className="sparkle sparkle-two"><Sparkles size={12} /></span></div><span className="placeholder-label">WORK IN PROGRESS</span><h2>{title}</h2><p>{description}</p><div className="placeholder-note"><span className="note-dot" />This section is part of your SmartFace workspace and will be available soon.</div><Link className="placeholder-link" to="/">Back to dashboard <ArrowRight size={15} /></Link></div></div>
}
