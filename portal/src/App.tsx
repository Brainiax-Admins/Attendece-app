import { Navigate, NavLink, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import {
  IconCalendar,
  IconChart,
  IconClock,
  IconGrid,
  IconLogout,
  IconSettings,
  IconShield,
  IconUsers,
} from './icons';
import Attendance from './pages/Attendance';
import Audit from './pages/Audit';
import CalendarPage from './pages/CalendarPage';
import Dashboard from './pages/Dashboard';
import Employees from './pages/Employees';
import Login from './pages/Login';
import Placeholder from './pages/Placeholder';
import Reports from './pages/Reports';
import Settings from './pages/Settings';

const nav = [
  { to: '/', end: true, label: 'Dashboard', icon: IconGrid },
  { to: '/employees', label: 'Employees', icon: IconUsers },
  { to: '/attendance', label: 'Attendance', icon: IconClock },
  { to: '/calendar', label: 'Calendar', icon: IconCalendar },
  { to: '/reports', label: 'Reports', icon: IconChart },
  { to: '/settings', label: 'Settings', icon: IconSettings },
  { to: '/audit', label: 'Audit log', icon: IconShield },
];

function Shell() {
  const { logout } = useAuth();
  return (
    <div className="portal">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">B</span>
          <div>
            <strong>BRX Attendance</strong>
            <div className="brand-sub">Operations control</div>
          </div>
        </div>
        <nav className="side-nav">
          {nav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink key={item.to} to={item.to} end={item.end}>
                <Icon size={18} />
                {item.label}
              </NavLink>
            );
          })}
        </nav>
        <div className="side-foot">
          <div className="side-user">
            <div className="side-avatar">HR</div>
            <div className="side-user-meta">
              <strong>HR admin</strong>
              <span>Portal session active</span>
            </div>
          </div>
          <button type="button" className="link" onClick={logout}>
            <IconLogout size={15} />
            Sign out
          </button>
        </div>
      </aside>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}

function Guard({ children }: { children: React.ReactNode }) {
  const { token, ready } = useAuth();
  if (!ready) return <div className="boot">Loading workspace…</div>;
  if (!token) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  const { token, ready } = useAuth();
  if (!ready) return <div className="boot">Loading workspace…</div>;

  return (
    <Routes>
      <Route path="/login" element={token ? <Navigate to="/" replace /> : <Login />} />
      <Route
        path="/"
        element={
          <Guard>
            <Shell />
          </Guard>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="employees" element={<Employees />} />
        <Route path="attendance" element={<Attendance />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="reports" element={<Reports />} />
        <Route path="settings" element={<Settings />} />
        <Route path="audit" element={<Audit />} />
        <Route path="*" element={<Placeholder title="Not found" />} />
      </Route>
    </Routes>
  );
}
