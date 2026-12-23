import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, type Dashboard } from '../api';
import { useAuth } from '../auth';
import { IconAlert, IconChart, IconCheck } from '../icons';

function todayKey() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export default function Reports() {
  const { token } = useAuth();
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setError(null);
    try {
      setData(await api.dashboard(token, todayKey()));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load report snapshot.');
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = data?.stats;
  const total = Math.max(stats?.totalEmployees ?? 1, 1);
  const bars = [
    { label: 'Present', value: stats?.present ?? 0, color: 'var(--ok)' },
    { label: 'Late', value: stats?.late ?? 0, color: 'var(--warn)' },
    { label: 'Working', value: stats?.working ?? 0, color: 'var(--working)' },
    { label: 'Absent', value: stats?.absent ?? 0, color: 'var(--danger)' },
  ];

  return (
    <div className="page-pad dash-page">
      <header className="page-head">
        <div>
          <div className="eyebrow">
            <IconChart size={13} />
            Analytics
          </div>
          <h1>Reports</h1>
          <p className="muted">Live distribution of today’s attendance — exports arrive with Postgres.</p>
        </div>
      </header>

      {error ? (
        <div className="banner bad" style={{ margin: 0 }}>
          <IconAlert size={16} />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="module-grid">
        <section className="card grow">
          <div className="card-head">
            <div className="card-head-left">
              <div className="card-head-icon">
                <IconChart size={18} />
              </div>
              <div>
                <div className="card-kicker">Today</div>
                <h2>Status mix</h2>
              </div>
            </div>
          </div>
          <div className="card-scroll">
            <div className="report-bars">
              {bars.map((b) => (
                <div key={b.label} className="report-bar">
                  <span>{b.label}</span>
                  <div className="track">
                    <div
                      className="fill"
                      style={{
                        width: `${Math.round((b.value / total) * 100)}%`,
                        background: `linear-gradient(90deg, ${b.color}, ${b.color})`,
                      }}
                    />
                  </div>
                  <strong>{b.value}</strong>
                </div>
              ))}
            </div>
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
                  <div className="card-kicker">Coverage</div>
                  <h2>Headcount</h2>
                </div>
              </div>
            </div>
            <div className="card-scroll">
              <div className="kpi-row">
                <div className="kpi">
                  <div className="kpi-label">Staff</div>
                  <div className="kpi-value">{stats?.totalEmployees ?? '—'}</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">On floor</div>
                  <div className="kpi-value">
                    {stats ? stats.present + stats.late + stats.working : '—'}
                  </div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">Rate</div>
                  <div className="kpi-value">
                    {stats ? `${Math.round(((stats.present + stats.late) / total) * 100)}%` : '—'}
                  </div>
                </div>
              </div>
              <ul className="feature-list flush">
                <li>
                  <span className="feature-ico">
                    <IconChart size={16} />
                  </span>
                  <div>
                    <strong>CSV / PDF packs</strong>
                    <span>Department and date-range exports for payroll and audits.</span>
                  </div>
                </li>
                <li>
                  <span className="feature-ico">
                    <IconCheck size={16} />
                  </span>
                  <div>
                    <strong>Late trend lines</strong>
                    <span>Weekly lateness and absence heatmaps once history is persisted.</span>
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
