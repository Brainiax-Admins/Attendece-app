import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth';
import {
  IconAlert,
  IconCheck,
  IconEye,
  IconEyeOff,
  IconKey,
  IconMoon,
  IconShield,
  IconSpark,
  IconSun,
  IconUser,
} from '../icons';
import { useTheme } from '../theme';

export default function Login() {
  const { login, startPreview, busy, error } = useAuth();
  const { resolved, setMode } = useTheme();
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
    <form onSubmit={onSubmit}>
      <div className="login-top">
        <div className="brand-mark" aria-hidden>
          <IconCheck size={28} />
        </div>
        <div className="theme-mini">
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            style={{ marginTop: 0 }}
            aria-label={resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={() => setMode(resolved === 'dark' ? 'light' : 'dark')}
          >
            {resolved === 'dark' ? <IconSun size={18} /> : <IconMoon size={18} />}
          </button>
        </div>
      </div>

      <h1>Sign in</h1>
      <p className="caption">Welcome back — use the credentials HR gave you.</p>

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
            style={{ paddingRight: '3rem' }}
          />
          <button
            type="button"
            className="linkish"
            style={{ position: 'absolute', right: '0.85rem', top: '50%', transform: 'translateY(-50%)', margin: 0 }}
            onClick={() => setShow((v) => !v)}
            aria-label={show ? 'Hide password' : 'Show password'}
          >
            {show ? <IconEyeOff size={18} /> : <IconEye size={18} />}
          </button>
        </div>
      </div>

      <button className="btn btn-primary" disabled={busy}>
        <IconShield size={18} />
        {busy ? 'Please wait…' : 'Sign in securely'}
      </button>
      <p className="muted-center">Forgot password? Contact HR.</p>
      <button type="button" className="linkish" disabled={busy} onClick={startPreview}>
        <IconSpark size={16} />
        Try preview
      </button>

      {error ? (
        <div className="error">
          <IconAlert size={18} />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="panel hint-panel">
        <IconShield size={20} />
        <p className="caption" style={{ margin: 0 }}>
          Open this site on your phone browser. Punch works only on the office network after HR
          creates your account.
        </p>
      </div>
    </form>
  );
}
