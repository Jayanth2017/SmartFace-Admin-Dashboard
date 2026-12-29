import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import './App.css'
import DashboardLayout from './layouts/DashboardLayout'
import { AuthProvider } from './auth/AuthContext'
import { useAuth } from './auth/useAuth'
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const PlaceholderPage = lazy(() => import('./pages/PlaceholderPage'))
const EmployeesPage = lazy(() => import('./pages/EmployeesPage'))
const AttendancePage = lazy(() => import('./pages/AttendancePage'))
const OfficesPage = lazy(() => import('./pages/OfficesPage'))
const ShiftsPage = lazy(() => import('./pages/ShiftsPage'))
const WeeklyHolidaysPage = lazy(() => import('./pages/WeeklyHolidaysPage'))
const CompOffPage = lazy(() => import('./pages/CompOffPage'))
const CompanyHolidaysPage = lazy(() => import('./pages/CompanyHolidaysPage'))
const LiveTrackingPage = lazy(() => import('./pages/LiveTrackingPage'))
const LeaveManagementPage = lazy(() => import('./pages/LeaveManagementPage'))
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'))

function ProtectedLayout() {
  const { admin, loading } = useAuth()
  if (loading) return <div className="route-loading">Checking your session…</div>
  return admin ? <Outlet /> : <Navigate to="/login" replace />
}

function LoginRoute() {
  const { admin, loading } = useAuth()
  if (loading) return <div className="route-loading">Checking your session…</div>
  return admin ? <Navigate to="/" replace /> : <LoginPage />
}

export default function App() {
  return <BrowserRouter><AuthProvider><Suspense fallback={<div className="route-loading">Loading workspace…</div>}>
    <Routes>
      <Route element={<ProtectedLayout />}>
        <Route element={<DashboardLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="employees" element={<EmployeesPage />} />
          <Route path="attendance" element={<AttendancePage />} />
          <Route path="live-tracking" element={<LiveTrackingPage />} />
          <Route path="leave-management" element={<LeaveManagementPage />} />
          <Route path="shifts" element={<ShiftsPage />} />
          <Route path="weekly-holidays" element={<WeeklyHolidaysPage />} />
          <Route path="company-holidays" element={<CompanyHolidaysPage />} />
          <Route path="comp-off" element={<CompOffPage />} />
          <Route path="offices" element={<OfficesPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="reports" element={<PlaceholderPage />} />
          <Route path="settings" element={<PlaceholderPage />} />
        </Route>
      </Route>
      <Route path="login" element={<LoginRoute />} />
      <Route path="*" element={<PlaceholderPage />} />
    </Routes>
  </Suspense></AuthProvider></BrowserRouter>
}
