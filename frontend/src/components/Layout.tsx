
import { NavLink, Outlet } from 'react-router-dom'
import {
  Layers,
  LayoutDashboard,
  FileText,
  ListFilter,
  Search,
  Settings,
  PanelLeft
} from 'lucide-react'

const links = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/documents', label: 'Kelola Dokumen', icon: FileText },
  { to: '/preprocessing', label: 'Preprocessing', icon: ListFilter },
  { to: '/search', label: 'Pencarian', icon: Search },
  { to: '/settings', label: 'Konfigurasi', icon: Settings },
]

export default function Layout() {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Layers size={20} />
          </div>

          <div>
            <strong>STBD</strong>
            <span>Sistem Temu Balik Dokumen</span>
          </div>
        </div>

        <div className="nav-label">WORKSPACE</div>

        <nav>
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `nav-link ${isActive ? 'active' : ''}`
              }
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <PanelLeft size={16} />
            <span>Local prototype</span>
          </div>

          <small>VSM · BM25 · LSI</small>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div>
            <span className="eyebrow">
              DOCUMENT RETRIEVAL · INDONESIA
            </span>
            <strong>Sistem Temu Balik Dokumen</strong>
          </div>

          <div className="status-pill">
            <span className="status-dot" />
            Local workspace
          </div>
        </header>

        <div className="page-container">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
