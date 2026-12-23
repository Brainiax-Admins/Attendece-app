import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth';
import { IconAlert, IconCheck, IconEye, IconEyeOff, IconKey, IconUser } from '../icons';

export default function Login() {
  const { login, busy, error } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await login(identifier.trim(), password);
    } catch {
      /* surfaced via auth.error */
    }
  }

  return (
    <div className="login-layout">
      <aside className="login-brand-panel">
        <div className="login-logo" aria-hidden>
          <IconCheck size={28} />
        </div>
        <p className="login-product">Office Attendance</p>
      </aside>

      <form className="login-card" onSubmit={onSubmit}>
        <h1>Sign in</h1>

        <div className="field">
          <label htmlFor="id">Employee ID or email</label>
          <div className="field-shell">
            <span className="field-icon">
              <IconUser size={18} />
            </span>
            <input
              id="id"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              disabled={busy}
              required
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="pw">Password</label>
          <div className="field-shell">
            <span className="field-icon">
              <IconKey size={18} />
            </span>
            <input
              id="pw"
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
              required
            />
            <button
              type="button"
              className="login-eye"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? 'Hide password' : 'Show password'}
            >
              {show ? <IconEyeOff size={18} /> : <IconEye size={18} />}
            </button>
          </div>
        </div>

        <button className="btn btn-primary login-submit" disabled={busy}>
          {busy ? 'Please wait…' : 'Sign in'}
        </button>

        {error ? (
          <div className="error">
            <IconAlert size={18} />
            <span>{error}</span>
          </div>
        ) : null}
      </form>
    </div>
  );
}
