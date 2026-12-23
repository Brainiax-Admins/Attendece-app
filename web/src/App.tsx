import { Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import { IconCalendar, IconHome, IconUser } from './icons';
import ChangePassword from './pages/ChangePassword';
import History from './pages/History';
import Home from './pages/Home';
import Login from './pages/Login';
import Profile from './pages/Profile';

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-shell">
      <div className="page">{children}</div>
      <nav className="nav" aria-label="Main">
        <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : undefined)}>
          <IconHome size={22} />
          Home
        </NavLink>
        <NavLink to="/history" className={({ isActive }) => (isActive ? 'active' : undefined)}>
          <IconCalendar size={22} />
          History
        </NavLink>
        <NavLink to="/profile" className={({ isActive }) => (isActive ? 'active' : undefined)}>
          <IconUser size={22} />
          Profile
        </NavLink>
      </nav>
    </div>
  );
}

export default function App() {
  const { session, previewMode } = useAuth();
  const signedIn = previewMode || Boolean(session);
  const mustChange = !previewMode && Boolean(session?.mustChangePassword);

  if (!signedIn) {
    return (
      <div className="app-shell">
        <div className="page page-scroll">
          <Routes>
            <Route path="*" element={<Login />} />
          </Routes>
        </div>
      </div>
    );
  }

  if (mustChange) {
    return (
      <div className="app-shell">
        <div className="page page-scroll">
          <ChangePassword first />
        </div>
      </div>
    );
  }

  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/history" element={<History />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/password" element={<ChangePassword />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}
