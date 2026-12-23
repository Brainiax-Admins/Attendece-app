import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError, type Dashboard } from '../api';
import { useAuth } from '../auth';
import { IconAlert, IconCheck, IconClock, IconRefresh, IconSearch } from '../icons';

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

export default function Attendance() {
  const { token } = useAuth();
  const [date, setDate] = useState(todayKey);
  const [data, setData] = useState<Dashboard | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'present' | 'late' | 'absent' | 'working'>('all');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      setData(await api.dashboard(token, date));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load attendance.');
    } finally {
      setLoading(false);
    }
  }, [token, date]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(() => {
    let list = data?.rows ?? [];
    if (filter !== 'all') list = list.filter((r) => r.status === filter);
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.employeeCode.toLowerCase().includes(q) ||
          r.department.toLowerCase().includes(q),
      );
    }
    return list;
  }, [data, filter, search]);

  const heading = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <div className="page-pad dash-page">
      <header className="page-head">
        <div>
          <div className="eyebrow">
            <IconClock size={13} />
            Presence ledger
          </div>
          <h1>Attendance</h1>
          <p className="muted">{heading}</p>
        </div>
        <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <label className="field" style={{ margin: 0, minWidth: 150 }}>
            <span className="sr-only">Date</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="search">
            <IconSearch size={16} />
            <span className="sr-only">Search</span>
            <input
              placeholder="Search people"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
      </header>

      <div className="chip-row" style={{ padding: 0 }}>
        {(
          [
            ['all', 'All'],
            ['present', 'Present'],
            ['late', 'Late'],
            ['working', 'Working'],
            ['absent', 'Absent'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className="chip"
            style={
              filter === key
                ? { borderColor: 'var(--accent)', background: 'var(--accent-soft)', color: 'var(--accent-strong)' }
                : undefined
            }
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="module-grid">
        <section className="card table-card">
          <div className="card-head">
            <div className="card-head-left">
              <div className="card-head-icon">
                <IconClock size={18} />
              </div>
              <div>
                <div className="card-kicker">Daily register</div>
                <h2>Punch detail</h2>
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
                  <th>Department</th>
                  <th>In</th>
                  <th>Out</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loading && !data ? (
                  <tr>
                    <td colSpan={5} className="muted">
                      Loading attendance…
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="muted">
                      No records for this filter.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.employeeId}>
                      <td>
                        <div className="person-cell">
                          <span className="avatar-sm">{initials(r.name)}</span>
                          <div>
                            <strong>{r.name}</strong>
                            <div className="muted" style={{ fontSize: '0.78rem', margin: 0 }}>
                              {r.employeeCode}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>{r.department}</td>
                      <td className="num">{fmtTime(r.checkIn)}</td>
                      <td className="num">{fmtTime(r.checkOut)}</td>
                      <td>
                        <span className={`pill ${r.status}`}>{r.status}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="module-stack">
          <section className="card grow">
            <div className="card-head">
              <div className="card-head-left">
                <div className="card-head-icon">
                  <IconCheck size={18} />
                </div>
                <div>
                  <div className="card-kicker">Snapshot</div>
                  <h2>Day overview</h2>
                </div>
              </div>
            </div>
            <div className="card-scroll">
              <div className="kpi-row">
                <div className="kpi">
                  <div className="kpi-label">Present</div>
                  <div className="kpi-value">{data?.stats.present ?? '—'}</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">Late</div>
                  <div className="kpi-value">{data?.stats.late ?? '—'}</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">Absent</div>
                  <div className="kpi-value">{data?.stats.absent ?? '—'}</div>
                </div>
              </div>
              <ul className="feature-list flush">
                <li>
                  <span className="feature-ico">
                    <IconClock size={16} />
                  </span>
                  <div>
                    <strong>Office IP punches</strong>
                    <span>Only office-network devices can submit attendance.</span>
                  </div>
                </li>
                <li>
                  <span className="feature-ico">
                    <IconCheck size={16} />
                  </span>
                  <div>
                    <strong>Device day lock</strong>
                    <span>One account per browser device for the calendar day.</span>
                  </div>
                </li>
              </ul>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
