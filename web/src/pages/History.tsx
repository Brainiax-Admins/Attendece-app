import { useEffect, useMemo, useState } from 'react';
import { api, ApiError, type HistoryDay, type MonthHistory } from '../api';
import { useAuth } from '../auth';
import {
  IconAlert,
  IconCalendar,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
} from '../icons';
import { preview } from '../preview';

function monthKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function fmtTime(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function mins(n: number | null | undefined) {
  if (n == null) return '—';
  const h = Math.floor(n / 60);
  const m = n % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

function statusLabel(status?: string) {
  if (!status) return 'No record';
  return status.replace(/_/g, ' ');
}

function dayLabel(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export default function History() {
  const { previewMode } = useAuth();
  const [month, setMonth] = useState(monthKey);
  const [data, setData] = useState<MonthHistory | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setError(null);
      try {
        const result = previewMode ? preview.history(month) : await api.history(month);
        if (!cancelled) setData(result);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof ApiError ? e.message : 'Could not load history.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [month, previewMode]);

  useEffect(() => {
    if (!calendarOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCalendarOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [calendarOpen]);

  const byDate = useMemo(() => {
    const map = new Map((data?.days ?? []).map((d) => [d.date, d]));
    return map;
  }, [data]);

  const list = useMemo(() => {
    return (data?.days ?? [])
      .slice()
      .reverse()
      .filter((d) => d.status && d.status !== 'holiday');
  }, [data]);

  const summary = useMemo(() => {
    const days = data?.days ?? [];
    let present = 0;
    let late = 0;
    let absent = 0;
    for (const d of days) {
      if (d.status === 'late') late += 1;
      else if (d.status === 'present' || d.status === 'missing') present += 1;
      else if (d.status === 'absent') absent += 1;
    }
    return { present: present + late, late, absent };
  }, [data]);

  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const startPad = (first.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: Array<{ day?: number; date?: string; status?: string }> = [
    ...Array.from({ length: startPad }, () => ({})),
    ...Array.from({ length: daysInMonth }, (_, i) => {
      const day = i + 1;
      const date = `${month}-${String(day).padStart(2, '0')}`;
      return { day, date, status: byDate.get(date)?.status };
    }),
  ];

  const currentMonth = monthKey();
  const canNext = month < currentMonth;
  const monthTitle = first.toLocaleString(undefined, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  function shift(delta: number) {
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    const next = monthKey(new Date(d.getUTCFullYear(), d.getUTCMonth(), 1));
    if (delta > 0 && next > currentMonth) return;
    setMonth(next);
  }

  function pickDay(date: string) {
    setCalendarOpen(false);
    const el = document.getElementById(`history-day-${date}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  return (
    <div className="history-screen">
      <header className="history-header">
        <div className="cal-toolbar">
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            style={{ marginTop: 0 }}
            onClick={() => shift(-1)}
            aria-label="Previous month"
          >
            <IconChevronLeft size={18} />
          </button>
          <div className="history-month">
            <strong>{monthTitle}</strong>
            {month === currentMonth ? <span className="chip ok history-now">This month</span> : null}
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            style={{ marginTop: 0 }}
            onClick={() => shift(1)}
            aria-label="Next month"
            disabled={!canNext}
          >
            <IconChevronRight size={18} />
          </button>
        </div>

        <div className="history-summary">
          <div className="history-total">
            <IconClock size={16} />
            <span>
              {Math.floor((data?.totalMinutes ?? 0) / 60)}h {(data?.totalMinutes ?? 0) % 60}m
            </span>
          </div>
          <button
            type="button"
            className="btn btn-ghost history-cal-btn"
            style={{ marginTop: 0 }}
            onClick={() => setCalendarOpen(true)}
          >
            <IconCalendar size={16} />
            Calendar
          </button>
        </div>

        <div className="history-legend">
          <span>
            <i className="leg present" />
            {summary.present} present
          </span>
          <span>
            <i className="leg late" />
            {summary.late} late
          </span>
          <span>
            <i className="leg absent" />
            {summary.absent} absent
          </span>
        </div>
      </header>

      <section className="panel history-panel" aria-label="Attendance history">
        {list.length === 0 ? (
          <p className="caption history-empty">No attendance records for this month yet.</p>
        ) : (
          <>
            <div className="history-cols history-cols-head">
              <span>Date</span>
              <span>Login</span>
              <span>Logout</span>
              <span>Hours</span>
            </div>
            <div className="history-list-body">
              {list.map((d: HistoryDay) => (
                <article key={d.date} id={`history-day-${d.date}`} className="history-item">
                  <div className="history-cols history-cols-row">
                    <div className="history-col date">
                      <strong>{dayLabel(d.date)}</strong>
                      <span className={`day-status ${d.status}`}>{statusLabel(d.status)}</span>
                    </div>
                    <div className="history-col time">
                      <b className="history-col-label">Login</b>
                      <span>{fmtTime(d.checkIn)}</span>
                    </div>
                    <div className="history-col time">
                      <b className="history-col-label">Logout</b>
                      <span>{fmtTime(d.checkOut)}</span>
                    </div>
                    <div className="history-col hours">
                      <b className="history-col-label">Hours</b>
                      <span>{mins(d.workedMinutes)}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      {calendarOpen ? (
        <div className="cal-sheet" role="dialog" aria-modal="true" aria-label="Month calendar">
          <button
            type="button"
            className="cal-sheet-backdrop"
            aria-label="Close calendar"
            onClick={() => setCalendarOpen(false)}
          />
          <div className="cal-sheet-panel">
            <div className="cal-sheet-head">
              <strong>{monthTitle}</strong>
              <button type="button" className="linkish" style={{ margin: 0 }} onClick={() => setCalendarOpen(false)}>
                Close
              </button>
            </div>
            <div className="cal-grid cal-head" aria-hidden>
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                <div key={`${d}-${i}`} className="cal-cell head">
                  {d}
                </div>
              ))}
            </div>
            <div className="cal-grid">
              {cells.map((c, i) =>
                c.day ? (
                  <button
                    key={i}
                    type="button"
                    className={`cal-cell interactive ${c.status ?? ''}`}
                    onClick={() => pickDay(c.date!)}
                    aria-label={`${c.date}${c.status ? `, ${c.status}` : ''}`}
                  >
                    {c.day}
                  </button>
                ) : (
                  <div key={i} className="cal-cell empty" />
                ),
              )}
            </div>
            <p className="caption cal-sheet-hint">Tap a day to jump to it in the list.</p>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="error">
          <IconAlert size={18} />
          <span>{error}</span>
        </div>
      ) : null}
    </div>
  );
}
