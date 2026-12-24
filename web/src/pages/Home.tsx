import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError, type Eligibility, type Today } from '../api';
import { useAuth } from '../auth';
import {
  IconAlert,
  IconCalendar,
  IconCheck,
  IconChevronRight,
  IconClock,
  IconLogIn,
  IconLogOut,
  IconUser,
} from '../icons';
import { preview } from '../preview';
import ThemeQuickControls from '../ThemeQuickControls';

function BrainiaxMark() {
  return (
    <svg className="bxh-mark" viewBox="0 0 72 72" aria-hidden>
      <defs>
        <linearGradient id="bxhMark" x1="10" y1="8" x2="62" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38bdf8" />
          <stop offset="0.42" stopColor="#6366f1" />
          <stop offset="1" stopColor="#ec4899" />
        </linearGradient>
      </defs>
      <g fill="url(#bxhMark)">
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

function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M6.2 9.4a5.8 5.8 0 0 1 11.6 0c0 4.2 1.4 5.6 1.4 5.6H4.8s1.4-1.4 1.4-5.6Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M10 18.2a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function ReportIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="5" y="4.5" width="14" height="16" rx="2.2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8.5 3.5v3M15.5 3.5v3M8.5 11h7M8.5 14.5h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function LeaveIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4.5 11.2 19.5 4.8 14.2 19.2l-2.3-5.4-5.4-2.6Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

function fmtClock(date: Date) {
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function fmtTime(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function fmtMins(n: number) {
  if (n < 60) return `${n}m`;
  const h = Math.floor(n / 60);
  const m = n % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function shiftDeltaMinutes(checkIn: string, attendanceDate: string, shiftStart: string) {
  const start = new Date(`${attendanceDate}T${shiftStart}:00`);
  if (Number.isNaN(start.getTime())) return 0;
  return Math.round((Date.parse(checkIn) - start.getTime()) / 60000);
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
  const [panel, setPanel] = useState<'alerts' | 'leave' | null>(null);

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
  const firstName = profile.name.split(/\s+/)[0] || profile.name;
  const greeting =
    clock.getHours() < 12 ? 'Good morning' : clock.getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const statusText = verified
    ? 'Connected to office network'
    : elig?.reasonCode === 'browser_locked'
      ? 'This device is already used by another employee today'
      : elig?.reason || 'Checking office connection…';

  const checkedIn = today?.state === 'working';
  const completed = today?.state === 'completed';
  const statusLabel = completed ? 'Checked Out' : checkedIn ? 'Checked In' : 'Not checked in';
  const punchLabel = punching
    ? 'Saving…'
    : !today || action === 'in'
      ? 'Clock In'
      : action === 'out'
        ? 'Clock Out'
        : 'Done for today';

  const delta =
    today?.checkIn && today.attendanceDate
      ? shiftDeltaMinutes(today.checkIn, today.attendanceDate, profile.shift.start)
      : 0;
  const earlyMins = today?.arrivalLabel === 'Early' ? Math.max(0, -delta) : 0;
  const lateMins = today?.arrivalLabel === 'Late' ? Math.max(0, delta) : 0;
  const summaryLabel = today?.arrivalLabel || 'Pending';

  return (
    <div className="bxh">
      <div className="bxh-decor" aria-hidden>
        <span className="bxh-blob bxh-blob-a" />
        <span className="bxh-blob bxh-blob-b" />
      </div>

      <header className="bxh-top">
        <div className="bxh-brand">
          <BrainiaxMark />
          <div>
            <p className="bxh-brand-name">
              Brainia<span>x</span>
            </p>
            <p className="bxh-brand-sub">IT Solutions & Telemarketing Company</p>
          </div>
        </div>
        <button
          type="button"
          className="bxh-bell"
          aria-label="Attendance alerts"
          onClick={() => setPanel('alerts')}
        >
          <BellIcon />
          {!verified || error ? <span className="bxh-bell-dot" /> : null}
        </button>
      </header>

      <section className="bxh-hello">
        <p className="bxh-hello-line">{greeting},</p>
        <h1>
          {firstName} <span aria-hidden>👋</span>
        </h1>
        <p className="bxh-hello-sub">Stay productive, be on time!</p>
      </section>

      <section className={`bxh-status ${completed ? 'done' : checkedIn ? 'in' : 'ready'}`} aria-label="Today">
        <div className="bxh-status-left">
          <div className="bxh-status-mark" aria-hidden>
            {checkedIn || completed ? <IconCheck size={34} /> : <IconClock size={34} />}
          </div>
          <p className="bxh-status-label">{statusLabel}</p>
        </div>
        <div className="bxh-status-copy">
          <p className="bxh-status-kicker">Current Time</p>
          <p className="bxh-status-time">{fmtClock(clock)}</p>
          <p className="bxh-status-date">
            <IconCalendar size={15} />
            {clock.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
          </p>
          <p className="bxh-status-shift">
            <IconClock size={14} />
            Shift: {profile.shift.start} – {profile.shift.end}
          </p>
        </div>
      </section>

      <button
        type="button"
        className="bxh-punch"
        disabled={!action || !verified || punching || busy}
        onClick={() => void punch()}
      >
        {action === 'out' ? <IconLogOut size={18} /> : <IconLogIn size={18} />}
        <span>{punchLabel}</span>
        {action ? <IconChevronRight size={18} /> : null}
      </button>

      {!verified ? <p className="bxh-network">{statusText}</p> : null}

      <div className="bxh-actions">
        <Link className="bxh-action" to="/history">
          <span className="bxh-action-icon blue">
            <ReportIcon />
          </span>
          <span>
            View
            <br />
            Reports
          </span>
        </Link>
        <button type="button" className="bxh-action" onClick={() => setPanel('leave')}>
          <span className="bxh-action-icon violet">
            <LeaveIcon />
          </span>
          <span>
            Leave
            <br />
            Request
          </span>
        </button>
        <Link className="bxh-action" to="/profile">
          <span className="bxh-action-icon green">
            <IconUser size={22} />
          </span>
          <span>Profile</span>
        </Link>
      </div>

      <section className="bxh-summary" aria-label="Today's summary">
        <div className="bxh-summary-head">
          <h2>Today&apos;s Summary</h2>
          <Link to="/history">
            View Details <IconChevronRight size={16} />
          </Link>
        </div>
        <div className="bxh-summary-grid">
          <div>
            <span className="bxh-summary-icon ok">
              <IconCheck size={16} />
            </span>
            <strong>{fmtMins(earlyMins)}</strong>
            <em>Early</em>
          </div>
          <div>
            <span className="bxh-summary-icon late">
              <IconClock size={16} />
            </span>
            <strong>{fmtMins(lateMins)}</strong>
            <em>Late</em>
          </div>
          <div>
            <span className="bxh-summary-icon cal">
              <IconCalendar size={16} />
            </span>
            <span className={`bxh-pill ${summaryLabel === 'Late' ? 'late' : summaryLabel === 'Early' ? 'early' : ''}`}>
              {summaryLabel}
            </span>
          </div>
        </div>
      </section>

      <section className="bxh-banner">
        <div>
          <h2>
            Be on time,
            <br />
            Achieve more!
          </h2>
          <p>A smarter workplace with Brainiax.</p>
        </div>
        <svg className="bxh-rocket" viewBox="0 0 120 90" aria-hidden>
          <path d="M78 18c12 8 18 22 16 36-10 2-22-2-32-12 4-12 10-20 16-24Z" fill="#818cf8" />
          <path d="M62 42c8 8 12 16 12 24-8 2-16-2-22-10 2-6 6-11 10-14Z" fill="#6366f1" />
          <circle cx="74" cy="36" r="5" fill="#e0e7ff" />
          <path d="M58 58c-6 8-8 16-6 22 8-2 14-8 18-14-4-2-8-5-12-8Z" fill="#fb923c" />
          <path d="M52 64c-4 6-5 12-3 16 5-1 9-5 12-10-3-2-6-4-9-6Z" fill="#f97316" />
          <circle cx="28" cy="28" r="2" fill="#c4b5fd" />
          <circle cx="40" cy="18" r="1.5" fill="#a5b4fc" />
          <circle cx="98" cy="62" r="2" fill="#c4b5fd" />
        </svg>
      </section>

      {error ? (
        <div className="bxh-error">
          <IconAlert size={18} />
          <span>{error}</span>
        </div>
      ) : null}

      {panel ? (
        <div className="bxh-sheet" role="dialog" aria-modal="true" aria-label={panel === 'leave' ? 'Leave request' : 'Attendance alerts'}>
          <button type="button" className="bxh-sheet-backdrop" aria-label="Close" onClick={() => setPanel(null)} />
          <div className="bxh-sheet-card">
            {panel === 'leave' ? (
              <>
                <h2>Leave Request</h2>
                <p>Leave requests are handled by your admin. This app records attendance only.</p>
              </>
            ) : (
              <>
                <h2>Today</h2>
                <p>{statusText}</p>
                <p>
                  Clock in: <strong>{fmtTime(today?.checkIn ?? null)}</strong>
                </p>
                <p>
                  Clock out: <strong>{fmtTime(today?.checkOut ?? null)}</strong>
                </p>
                <div className="bxh-sheet-theme">
                  <ThemeQuickControls />
                </div>
              </>
            )}
            <button type="button" className="bxh-sheet-close" onClick={() => setPanel(null)}>
              Close
            </button>
          </div>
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
            <h2>{toast.type === 'in' ? 'Clocked in' : 'Clocked out'}</h2>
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
