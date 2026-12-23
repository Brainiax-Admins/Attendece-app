import { useState, type FormEvent } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { IconLock, IconSpark } from '../icons';

export default function Login() {
  const { login, busy, error, clearError } = useAuth();
  const [password, setPassword] = useState('');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    clearError();
    try {
      await login(password);
    } catch {
      /* auth.error */
    }
  }

  return (
    <div className="login-screen">
      <section className="login-visual" aria-hidden>
        <div className="login-visual-copy">
          <div className="eyebrow" style={{ color: '#99f6e4' }}>
            <IconSpark size={14} />
            BRX Attendance
          </div>
          <h2>The backbone of office presence.</h2>
          <p>Live punch visibility, staff directory, and HR controls — designed for clarity at a glance.</p>
        </div>
      </section>
      <div className="login-panel">
        <form className="login-card" onSubmit={onSubmit}>
          <div className="brand-mark lg">B</div>
          <div>
            <h1>Welcome back</h1>
            <p className="muted">Sign in with the shared portal password to continue.</p>
          </div>
          {!api.configured() ? (
            <div className="banner warn">
              Set <code>VITE_API_BASE_URL</code> and run <code>npm run dev:portal</code> in backend.
            </div>
          ) : null}
          <label className="field">
            <span>Portal password</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
              required
              placeholder="••••••••••••"
            />
          </label>
          <button className="btn primary" disabled={busy || !api.configured()}>
            <IconLock size={16} />
            {busy ? 'Signing in…' : 'Enter portal'}
          </button>
          {error ? <div className="banner bad">{error}</div> : null}
        </form>
      </div>
    </div>
  );
}
