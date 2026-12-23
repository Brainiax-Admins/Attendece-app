import { IconLock, IconSettings, IconShield } from '../icons';

export default function Settings() {
  return (
    <div className="page-pad dash-page">
      <header className="page-head">
        <div>
          <div className="eyebrow">
            <IconSettings size={13} />
            Control plane
          </div>
          <h1>Settings</h1>
          <p className="muted">Office networks, shifts, and portal access — mock defaults for now.</p>
        </div>
      </header>

      <div className="module-grid">
        <section className="card grow">
          <div className="card-head">
            <div className="card-head-left">
              <div className="card-head-icon">
                <IconSettings size={18} />
              </div>
              <div>
                <div className="card-kicker">Workplace</div>
                <h2>Office policy</h2>
              </div>
            </div>
          </div>
          <div className="card-scroll">
            <div className="panel-body">
              <div className="settings-list">
                <div className="settings-row">
                  <div>
                    <strong>Require office IP</strong>
                    <span>Punches only accepted from registered office networks.</span>
                  </div>
                  <button type="button" className="toggle on" aria-label="Require office IP on" />
                </div>
                <div className="settings-row">
                  <div>
                    <strong>Device day lock</strong>
                    <span>Bind one employee account to a browser for the day.</span>
                  </div>
                  <button type="button" className="toggle on" aria-label="Device day lock on" />
                </div>
                <div className="settings-row">
                  <div>
                    <strong>Late grace window</strong>
                    <span>15 minutes after shift start before marking late.</span>
                  </div>
                  <span className="pill working">15 min</span>
                </div>
                <div className="settings-row">
                  <div>
                    <strong>Default shift</strong>
                    <span>Applied when creating new employees.</span>
                  </div>
                  <span className="pill present">Day</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <aside className="module-stack">
          <section className="card grow">
            <div className="card-head">
              <div className="card-head-left">
                <div className="card-head-icon">
                  <IconLock size={18} />
                </div>
                <div>
                  <div className="card-kicker">Access</div>
                  <h2>Portal & networks</h2>
                </div>
              </div>
            </div>
            <div className="card-scroll">
              <ul className="feature-list flush">
                <li>
                  <span className="feature-ico">
                    <IconLock size={16} />
                  </span>
                  <div>
                    <strong>Shared HR credential</strong>
                    <span>Currently hardcoded via PORTAL_PASSWORD on the mock API.</span>
                  </div>
                </li>
                <li>
                  <span className="feature-ico">
                    <IconShield size={16} />
                  </span>
                  <div>
                    <strong>JWT session</strong>
                    <span>Bearer tokens for dashboard, employees, and future modules.</span>
                  </div>
                </li>
              </ul>
              <div className="chip-row">
                <span className="chip">127.0.0.1</span>
                <span className="chip">Office LAN</span>
                <span className="chip">VPN egress</span>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
