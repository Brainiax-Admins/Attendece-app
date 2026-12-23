import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError, type Dashboard as DashboardData } from '../api';
import { useAuth } from '../auth';
import {
  IconAlert,
  IconCalendar,
  IconCheck,
  IconClock,
  IconRefresh,
  IconSearch,
  IconUser,
  IconUsers,
} from '../icons';

function todayKey() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function fmtTime(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

function statusLabel(row: DashboardData['rows'][number]) {
  if (row.status === 'absent') return 'Absent';
  if (row.status === 'working') return 'Working';
  if (row.status === 'late') return row.lateMinutes ? `Late ${row.lateMinutes} min` : 'Late';
  return 'Present';
}

export default function Dashboard() {
  const { token } = useAuth();
  const [date, setDate] = useState(todayKey);
  const [data, setData] = useState<DashboardData | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      setData(await api.dashboard(token, date));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [token, date]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q || !data) return data?.rows ?? [];
    return data.rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.employeeCode.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q),
    );
  }, [data, search]);

  const [y, m] = date.split('-').map(Number);
  const monthStart = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const pad = (monthStart.getUTCDay() + 6) % 7;
  const cells = [
    ...Array.from({ length: pad }, () => null as number | null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const headingDate = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const stats = data?.stats;
  const presentPct =
    stats && stats.totalEmployees
      ? Math.round((stats.present / stats.totalEmployees) * 100)
      : 0;

  return (
    <div className="page-pad dash-page">
      <header className="page-head">
        <div>
          <div className="eyebrow">
            <IconCheck size={13} />
            Live operations
          </div>
          <h1>Dashboard</h1>
          <p className="muted">{headingDate}</p>
        </div>
        <label className="search">
          <IconSearch size={16} />
          <span className="sr-only">Search employees</span>
          <input
            placeholder="Search employees"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </header>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-label">Total employees</div>
            <div className="stat-icon">
              <IconUsers size={16} />
            </div>
          </div>
          <div className="stat-value">{stats?.totalEmployees ?? '—'}</div>
          <div className="stat-hint">Active accounts</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-label">Present</div>
            <div className="stat-icon ok">
              <IconCheck size={16} />
            </div>
          </div>
          <div className="stat-value">{stats?.present ?? '—'}</div>
          <div className="stat-hint">{presentPct}% of staff</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-label">Late</div>
            <div className="stat-icon warn">
              <IconAlert size={16} />
            </div>
          </div>
          <div className="stat-value">{stats?.late ?? '—'}</div>
          <div className="stat-hint">After grace</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-label">Absent</div>
            <div className="stat-icon danger">
              <IconUser size={16} />
            </div>
          </div>
          <div className="stat-value">{stats?.absent ?? '—'}</div>
          <div className="stat-hint">No check-in yet</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-label">Currently working</div>
            <div className="stat-icon info">
              <IconClock size={16} />
            </div>
          </div>
          <div className="stat-value">{stats?.working ?? '—'}</div>
          <div className="stat-hint">Not punched out</div>
        </div>
      </div>

      <div className="dash-grid">
        <section className="card table-card">
          <div className="card-head">
            <div className="card-head-left">
              <div className="card-head-icon">
                <IconClock size={18} />
              </div>
              <div>
                <div className="card-kicker">Attendance feed</div>
                <h2>Today’s punches</h2>
              </div>
            </div>
            <button type="button" className="btn ghost sm" onClick={() => void load()} disabled={loading}>
              <IconRefresh size={14} />
              Refresh
            </button>
          </div>
          {error ? (
            <div className="banner bad">
              <IconAlert size={16} />
              <span>{error}</span>
            </div>
          ) : null}
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>ID</th>
                  <th>Department</th>
                  <th>In</th>
                  <th>Out</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loading && !data ? (
                  <tr>
                    <td colSpan={6} className="muted">
                      Loading live attendance…
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="muted">
                      No rows match your search.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.employeeId}>
                      <td>
                        <div className="person-cell">
                          <span className="avatar-sm">{initials(r.name)}</span>
                          <strong>{r.name}</strong>
                        </div>
                      </td>
                      <td>{r.employeeCode}</td>
                      <td>{r.department}</td>
                      <td className="num">{fmtTime(r.checkIn)}</td>
                      <td className="num">{fmtTime(r.checkOut)}</td>
                      <td>
                        <span className={`pill ${r.status}`}>{statusLabel(r)}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="card cal-card">
          <div className="cal-toolbar">
            <div className="card-head-left" style={{ padding: 0 }}>
              <div className="card-head-icon">
                <IconCalendar size={18} />
              </div>
              <strong>
                {monthStart.toLocaleString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })}
              </strong>
            </div>
            <button type="button" className="btn ghost sm" onClick={() => setDate(todayKey())}>
              Today
            </button>
          </div>
          <div className="cal-grid head">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
              <span key={`${d}-${i}`}>{d}</span>
            ))}
          </div>
          <div className="cal-grid">
            {cells.map((day, i) =>
              day ? (
                <button
                  key={i}
                  type="button"
                  className={`cal-day ${date === `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}` ? 'selected' : ''}`}
                  onClick={() =>
                    setDate(`${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`)
                  }
                >
                  {day}
                </button>
              ) : (
                <span key={i} />
              ),
            )}
          </div>
          <p className="muted cal-hint">Select a date to review every employee’s attendance for that day.</p>
        </aside>
      </div>
    </div>
  );
}
