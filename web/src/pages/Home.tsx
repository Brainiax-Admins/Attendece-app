import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError, type Eligibility, type Today } from '../api';
import { useAuth } from '../auth';
import {
  IconAlert,
  IconCheck,
  IconClock,
  IconLogIn,
  IconLogOut,
  IconShield,
  IconWifi,
  IconWifiOff,
} from '../icons';
import { preview } from '../preview';
import ThemeQuickControls from '../ThemeQuickControls';

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

function fmtTime(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function mins(n: number) {
  const h = Math.floor(n / 60);
  const m = n % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

type PunchToast = {
  type: 'in' | 'out';
  at: string;
};

export default function Home() {
  const { profile, previewMode, busy } = useAuth();
  const [today, setToday] = useState<Today | null>(null);
  const [elig, setElig] = useState<Eligibility | null>(null);
  const [clock, setClock] = useState(() => new Date());
  const [error, setError] = useState<string | null>(null);
  const [punching, setPunching] = useState(false);
  const [toast, setToast] = useState<PunchToast | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      if (previewMode) {
        setElig(preview.eligibility());
        setToday(preview.today());
        return;
      }
      const [e, t] = await Promise.all([api.eligibility(), api.today()]);
      setElig(e);
      setToday(t);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not refresh attendance.');
    }
  }, [previewMode]);

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => setClock(new Date()), 1000);
    const onVis = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [refresh]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(id);
  }, [toast]);

  const action = useMemo(() => {
    if (!today) return null;
    if (today.state === 'ready') return 'in' as const;
    if (today.state === 'working') return 'out' as const;
    return null;
  }, [today]);

  async function punch() {
    if (!action || !elig?.allowed || !elig.challenge) return;
    const kind = action;
    setPunching(true);
    setError(null);
    try {
      if (previewMode) {
        const next = preview.punch(kind);
        setToday(next);
        setElig(preview.eligibility());
        setToast({
          type: kind,
          at: kind === 'in' ? (next.checkIn ?? new Date().toISOString()) : (next.checkOut ?? new Date().toISOString()),
        });
      } else {
        const result = await api.punch(kind, elig.challenge);
        setToday(result);
        setElig(await api.eligibility());
        setToast({
          type: kind,
          at:
            kind === 'in'
              ? (result.checkIn ?? result.recordedAt)
              : (result.checkOut ?? result.recordedAt),
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Punch failed.');
      void refresh();
    } finally {
      setPunching(false);
    }
  }

  if (!profile) return null;

  const verified = elig?.reasonCode === 'verified';
  const label =
    action === 'in' ? 'Punch In' : action === 'out' ? 'Punch Out' : 'Done for today';
  const greeting =
    clock.getHours() < 12 ? 'Good morning' : clock.getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const statusText = verified
    ? 'Connected to office network'
    : elig?.reasonCode === 'browser_locked'
      ? 'This device is already used by another employee today'
      : elig?.reason || 'Checking office connection…';

  return (
    <div className="home-screen">
      <div className="home-status-wrap">
        <div
          className={`home-status ${verified ? 'ok' : 'bad'}`}
          role="status"
          title={statusText}
        >
          <span className="home-status-icon" aria-hidden>
            {verified ? <IconWifi size={15} /> : <IconWifiOff size={15} />}
          </span>
          <span className="home-status-text">{statusText}</span>
          {verified ? <span className="home-status-live" aria-hidden /> : null}
        </div>
      </div>

      <header className="home-top">
        <div className="avatar" aria-hidden>
          {initials(profile.name)}
        </div>
        <div className="home-top-copy">
          <strong className="home-greet">
            {greeting}, {profile.name.split(' ')[0]}
          </strong>
          <div className="caption home-sub">
            {profile.employeeCode} · {profile.department || 'Employee'}
          </div>
        </div>
        <ThemeQuickControls />
      </header>

      <section className="home-hero" aria-label="Today">
        <div className="home-hero-glow" aria-hidden />
        <div className="clock">
          {clock.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
        </div>
        <p className="home-meta">
          <span>
            {clock.toLocaleDateString(undefined, {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
            })}
          </span>
          <span className="home-meta-dot" aria-hidden />
          <span>
            Shift {profile.shift.start}–{profile.shift.end}
          </span>
        </p>

        <button
          className={`punch ${action ?? 'done'}`}
          disabled={!action || !verified || punching || busy}
          onClick={() => void punch()}
        >
          <span className="punch-inner">
            {action === 'in' ? (
              <IconLogIn size={26} />
            ) : action === 'out' ? (
              <IconLogOut size={26} />
            ) : (
              <IconShield size={26} />
            )}
            <strong>{punching ? 'Saving…' : label}</strong>
            {action ? <span>Tap to confirm</span> : <span>See you tomorrow</span>}
          </span>
        </button>
      </section>

      <div className="stats" aria-label="Today's attendance">
        <div className="stat">
          <div className="stat-icon">
            <IconLogIn size={17} />
          </div>
          <b>Login</b>
          <span className="stat-value">{fmtTime(today?.checkIn ?? null)}</span>
        </div>
        <div className="stat">
          <div className="stat-icon">
            <IconLogOut size={17} />
          </div>
          <b>Logout</b>
          <span className="stat-value">{fmtTime(today?.checkOut ?? null)}</span>
        </div>
        <div className="stat">
          <div className="stat-icon">
            <IconClock size={17} />
          </div>
          <b>Today</b>
          <span className="stat-value">
            {today?.checkIn ? mins(today.workedMinutes) : '—'}
            {today?.arrivalLabel ? (
              <span className="stat-note">{today.arrivalLabel}</span>
            ) : null}
          </span>
        </div>
      </div>

      {error ? (
        <div className="error">
          <IconAlert size={18} />
          <span>{error}</span>
        </div>
      ) : null}

      {toast ? (
        <div className="punch-toast" role="dialog" aria-live="polite" aria-label="Punch confirmed">
          <button
            type="button"
            className="punch-toast-backdrop"
            aria-label="Dismiss"
            onClick={() => setToast(null)}
          />
          <div className="punch-toast-card">
            <div className="punch-toast-icon" aria-hidden>
              <IconCheck size={28} />
            </div>
            <h2>{toast.type === 'in' ? 'Punched in' : 'Punched out'}</h2>
            <p className="caption">
              Recorded at <strong>{fmtTime(toast.at)}</strong>
            </p>
            <p className="punch-toast-note">
              {toast.type === 'in' ? 'Have a productive day.' : 'Thanks — see you next shift.'}
            </p>
            <button type="button" className="btn btn-primary" style={{ marginTop: '1rem' }} onClick={() => setToast(null)}>
              Done
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
