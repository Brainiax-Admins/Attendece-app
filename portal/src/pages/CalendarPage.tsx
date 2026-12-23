import { useMemo, useState } from 'react';
import { IconCalendar, IconCheck } from '../icons';

function todayKey() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

const holidays = [
  { date: '2026-12-25', label: 'Christmas Day', type: 'Holiday' },
  { date: '2027-01-01', label: 'New Year’s Day', type: 'Holiday' },
  { date: '2026-12-31', label: 'Year-end close', type: 'Ops' },
];

export default function CalendarPage() {
  const today = todayKey();
  const [cursor, setCursor] = useState(() => {
    const [y, m] = today.split('-').map(Number);
    return { y, m };
  });

  const monthStart = useMemo(() => new Date(Date.UTC(cursor.y, cursor.m - 1, 1)), [cursor]);
  const daysInMonth = useMemo(
    () => new Date(Date.UTC(cursor.y, cursor.m, 0)).getUTCDate(),
    [cursor],
  );
  const pad = (monthStart.getUTCDay() + 6) % 7;
  const cells = [
    ...Array.from({ length: pad }, () => null as number | null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const title = monthStart.toLocaleString(undefined, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  function shift(delta: number) {
    const d = new Date(Date.UTC(cursor.y, cursor.m - 1 + delta, 1));
    setCursor({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 });
  }

  const monthHolidays = holidays.filter((h) => h.date.startsWith(`${cursor.y}-${String(cursor.m).padStart(2, '0')}`));

  return (
    <div className="page-pad dash-page">
      <header className="page-head">
        <div>
          <div className="eyebrow">
            <IconCalendar size={13} />
            Company calendar
          </div>
          <h1>Calendar</h1>
          <p className="muted">Holidays, ops markers, and day context for HR planning.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button type="button" className="btn ghost sm" onClick={() => shift(-1)}>
            Prev
          </button>
          <button
            type="button"
            className="btn ghost sm"
            onClick={() => {
              const [y, m] = today.split('-').map(Number);
              setCursor({ y, m });
            }}
          >
            Today
          </button>
          <button type="button" className="btn ghost sm" onClick={() => shift(1)}>
            Next
          </button>
        </div>
      </header>

      <div className="module-grid">
        <section className="card grow">
          <div className="card-head">
            <div className="card-head-left">
              <div className="card-head-icon">
                <IconCalendar size={18} />
              </div>
              <div>
                <div className="card-kicker">Month view</div>
                <h2>{title}</h2>
              </div>
            </div>
          </div>
          <div className="card-scroll">
            <div className="month-board">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <div key={d} className="month-cell head">
                  {d}
                </div>
              ))}
              {cells.map((day, i) => {
                if (!day) return <div key={i} className="month-cell muted-day" />;
                const key = `${cursor.y}-${String(cursor.m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const marked = holidays.some((h) => h.date === key);
                return (
                  <div key={i} className={`month-cell ${key === today ? 'today' : ''}`}>
                    <span>{day}</span>
                    {marked ? <span className="dot" /> : <span />}
                  </div>
                );
              })}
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
                  <div className="card-kicker">This month</div>
                  <h2>Key dates</h2>
                </div>
              </div>
            </div>
            <div className="card-scroll">
              <ul className="feature-list flush">
                {monthHolidays.length === 0 ? (
                  <li>
                    <span className="feature-ico">
                      <IconCalendar size={16} />
                    </span>
                    <div>
                      <strong>No marked dates</strong>
                      <span>Company holidays for this month will appear here.</span>
                    </div>
                  </li>
                ) : (
                  monthHolidays.map((h) => (
                    <li key={h.date}>
                      <span className="feature-ico">
                        <IconCalendar size={16} />
                      </span>
                      <div>
                        <strong>{h.label}</strong>
                        <span>
                          {h.date} · {h.type}
                        </span>
                      </div>
                    </li>
                  ))
                )}
              </ul>
              <div className="chip-row">
                <span className="chip">
                  <span className="dot" style={{ background: 'var(--accent)' }} /> Holiday
                </span>
                <span className="chip">Today highlight</span>
                <span className="chip">Ops close</span>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
