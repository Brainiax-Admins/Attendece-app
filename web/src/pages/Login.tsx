import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth';
import { IconAlert, IconEye, IconEyeOff, IconLogIn, IconUser } from '../icons';

function BrainiaxMark() {
  return (
    <svg className="bx-mark" viewBox="0 0 72 72" aria-hidden>
      <defs>
        <linearGradient id="bxMark" x1="10" y1="8" x2="62" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38bdf8" />
          <stop offset="0.42" stopColor="#6366f1" />
          <stop offset="1" stopColor="#ec4899" />
        </linearGradient>
      </defs>
      <g fill="url(#bxMark)">
        <rect x="12" y="8" width="9" height="30" rx="4.5" transform="rotate(-38 16.5 23)" />
        <rect x="24" y="4" width="9" height="30" rx="4.5" transform="rotate(-38 28.5 19)" />
        <rect x="36" y="8" width="9" height="28" rx="4.5" transform="rotate(-38 40.5 22)" />
        <rect x="27" y="34" width="9" height="28" rx="4.5" transform="rotate(-38 31.5 48)" />
        <rect x="39" y="30" width="9" height="30" rx="4.5" transform="rotate(-38 43.5 45)" />
        <rect x="51" y="34" width="9" height="28" rx="4.5" transform="rotate(-38 55.5 48)" />
        <rect x="12" y="34" width="9" height="28" rx="4.5" transform="rotate(38 16.5 48)" />
        <rect x="24" y="38" width="9" height="28" rx="4.5" transform="rotate(38 28.5 52)" />
        <rect x="36" y="34" width="9" height="26" rx="4.5" transform="rotate(38 40.5 47)" />
        <rect x="27" y="8" width="9" height="26" rx="4.5" transform="rotate(38 31.5 21)" />
        <rect x="39" y="6" width="9" height="28" rx="4.5" transform="rotate(38 43.5 20)" />
        <rect x="51" y="10" width="9" height="26" rx="4.5" transform="rotate(38 55.5 23)" />
      </g>
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="5" y="11" width="14" height="9" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function ClockBadge() {
  return (
    <svg className="bx-clock-art" viewBox="0 0 120 120" aria-hidden>
      <defs>
        <linearGradient id="bxClockRing" x1="20" y1="10" x2="100" y2="110">
          <stop stopColor="#c4b5fd" />
          <stop offset="1" stopColor="#818cf8" />
        </linearGradient>
        <linearGradient id="bxClockFace" x1="30" y1="20" x2="90" y2="100">
          <stop stopColor="#eef2ff" />
          <stop offset="1" stopColor="#c7d2fe" />
        </linearGradient>
        <linearGradient id="bxClockCheck" x1="70" y1="70" x2="112" y2="112">
          <stop stopColor="#60a5fa" />
          <stop offset="1" stopColor="#2563eb" />
        </linearGradient>
      </defs>
      <circle cx="56" cy="54" r="46" fill="none" stroke="url(#bxClockRing)" strokeWidth="7" opacity="0.85" />
      <circle cx="56" cy="54" r="36" fill="url(#bxClockFace)" />
      <path d="M56 24v6M56 78v6M22 54h6M84 54h6" stroke="#818cf8" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M42 55.5 52 65.5 72 43" fill="none" stroke="#4f46e5" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="88" cy="86" r="18" fill="url(#bxClockCheck)" />
      <path d="M80 86.5 85.5 92 97 79.5" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PeopleIcon() {
  return (
    <svg width="28" height="22" viewBox="0 0 28 22" fill="currentColor" aria-hidden>
      <circle cx="14" cy="6.2" r="3.3" />
      <circle cx="6.4" cy="8" r="2.6" />
      <circle cx="21.6" cy="8" r="2.6" />
      <path d="M8.2 20.5c.6-3.4 2.8-5.2 5.8-5.2s5.2 1.8 5.8 5.2" />
      <path d="M2.2 20.2c.4-2.6 1.9-4 4.2-4 .7 0 1.3.1 1.9.4" />
      <path d="M25.8 20.2c-.4-2.6-1.9-4-4.2-4-.7 0-1.3.1-1.9.4" />
    </svg>
  );
}

export default function Login() {
  const { login, busy, error } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);

  useEffect(() => {
    const previous = document.title;
    document.title = 'Brainiax Attendance';
    return () => {
      document.title = previous;
    };
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await login(identifier.trim(), password);
    } catch {
      /* surfaced via auth.error */
    }
  }

  return (
    <div className="bx-login">
      <div className="bx-login-bg" aria-hidden>
        <span className="bx-orbit bx-orbit-a" />
        <span className="bx-orbit bx-orbit-b" />
      </div>

      <div className="bx-login-shell">
        <header className="bx-brand">
          <BrainiaxMark />
          <p className="bx-brand-name">
            Brainia<span>x</span>
          </p>
          <p className="bx-brand-sub">IT Solutions & Telemarketing Company</p>
        </header>

        <section className="bx-hero">
          <div>
            <h1>
              Brainiax
              <span>Attendance</span>
            </h1>
            <p className="bx-tagline">Track. Manage. Be On Time.</p>
            <span className="bx-rule" />
          </div>
          <ClockBadge />
        </section>

        <form className="bx-form" onSubmit={onSubmit}>
          <label className="bx-field">
            <span className="sr-only">Username</span>
            <span className="bx-field-icon">
              <IconUser size={18} />
            </span>
            <input
              id="id"
              autoComplete="username"
              placeholder="Username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              disabled={busy}
              required
            />
          </label>

          <label className="bx-field">
            <span className="sr-only">Password</span>
            <span className="bx-field-icon">
              <LockIcon />
            </span>
            <input
              id="pw"
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
              required
            />
            <button
              type="button"
              className="bx-eye"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? 'Hide password' : 'Show password'}
            >
              {show ? <IconEye size={18} /> : <IconEyeOff size={18} />}
            </button>
          </label>

          <button className="bx-submit" disabled={busy}>
            <IconLogIn size={18} />
            {busy ? 'Please wait…' : 'Sign In'}
          </button>

          {error ? (
            <div className="bx-error">
              <IconAlert size={18} />
              <span>{error}</span>
            </div>
          ) : null}
        </form>

        <p className="bx-powered">
          <span />
          Powered by <strong>Brainiax</strong>
          <span />
        </p>
      </div>

      <footer className="bx-wave">
        <svg viewBox="0 0 1440 220" preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient id="bxWaveBack" x1="0" y1="0" x2="1" y2="1">
              <stop stopColor="#ddd6fe" />
              <stop offset="1" stopColor="#a5b4fc" />
            </linearGradient>
            <linearGradient id="bxWaveFront" x1="0" y1="0" x2="0.8" y2="1">
              <stop stopColor="#c4b5fd" />
              <stop offset="1" stopColor="#6366f1" />
            </linearGradient>
          </defs>
          <path
            d="M0 92c220-70 420-40 640 8 250 54 430 20 800-46v166H0Z"
            fill="url(#bxWaveBack)"
            opacity="0.9"
          />
          <path
            d="M0 128c240 58 430 70 680 18 250-52 430-18 760 28v46H0Z"
            fill="url(#bxWaveFront)"
          />
        </svg>
        <div className="bx-wave-copy">
          <span className="bx-people" aria-hidden>
            <PeopleIcon />
          </span>
          <p>Brainiax</p>
        </div>
      </footer>
    </div>
  );
}
