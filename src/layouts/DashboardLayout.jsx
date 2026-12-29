import { Outlet } from 'react-router-dom'
import Sidebar from '../components/Sidebar'
import Topbar from '../components/Topbar'

export default function DashboardLayout() {
  return <div className="app-frame"><Sidebar /><main className="main-shell"><Topbar /><div className="page-body"><Outlet /></div></main></div>
}
