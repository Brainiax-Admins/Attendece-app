import { IconShield, IconUsers, IconLock, IconCheck } from '../icons';

const events = [
  {
    title: 'Portal sign-in',
    detail: 'HR admin authenticated with shared portal password.',
    time: 'Just now',
    icon: IconLock,
  },
  {
    title: 'Dashboard viewed',
    detail: 'Live attendance snapshot loaded for today.',
    time: 'Moments ago',
    icon: IconCheck,
  },
  {
    title: 'Employee directory opened',
    detail: 'Staff list fetched from mock PortalStore.',
    time: 'Earlier',
    icon: IconUsers,
  },
  {
    title: 'Integrity baseline',
    detail: 'Device day-lock and office-IP rules enforced on employee web.',
    time: 'System',
    icon: IconShield,
  },
];

export default function Audit() {
  return (
    <div className="page-pad dash-page">
      <header className="page-head">
        <div>
          <div className="eyebrow">
            <IconShield size={13} />
            Traceability
          </div>
          <h1>Audit log</h1>
          <p className="muted">Immutable HR actions and punch integrity — preview trail for the mock portal.</p>
        </div>
      </header>

      <div className="module-grid">
        <section className="card grow">
          <div className="card-head">
            <div className="card-head-left">
              <div className="card-head-icon">
                <IconShield size={18} />
              </div>
              <div>
                <div className="card-kicker">Activity</div>
                <h2>Recent events</h2>
              </div>
            </div>
          </div>
          <div className="card-scroll">
            <div className="panel-body">
              {events.map((e) => {
                const Icon = e.icon;
                return (
                  <div key={e.title} className="audit-item">
                    <span className="feature-ico">
                      <Icon size={16} />
                    </span>
                    <div>
                      <strong>{e.title}</strong>
                      <span>{e.detail}</span>
                    </div>
                    <div className="audit-time">{e.time}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <aside className="module-stack">
          <section className="card grow">
            <div className="card-head">
              <div>
                <div className="card-kicker">Coverage</div>
                <h2>What we capture</h2>
              </div>
            </div>
            <div className="card-scroll">
              <ul className="feature-list flush">
                <li>
                  <span className="feature-ico">
                    <IconLock size={16} />
                  </span>
                  <div>
                    <strong>Auth events</strong>
                    <span>Portal login, logout, and failed attempts.</span>
                  </div>
                </li>
                <li>
                  <span className="feature-ico">
                    <IconUsers size={16} />
                  </span>
                  <div>
                    <strong>Directory changes</strong>
                    <span>Employee create / deactivate once Postgres is live.</span>
                  </div>
                </li>
                <li>
                  <span className="feature-ico">
                    <IconShield size={16} />
                  </span>
                  <div>
                    <strong>Punch integrity</strong>
                    <span>Blocked buddy-punch attempts and IP rejects.</span>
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
