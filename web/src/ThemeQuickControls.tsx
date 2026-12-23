import { useEffect, useId, useRef, useState } from 'react';
import { IconCheck, IconMoon, IconPalette, IconSun } from './icons';
import { ACCENTS, useTheme } from './theme';

/** Compact home-header controls: light/dark switch + accent dropdown. */
export default function ThemeQuickControls() {
  const { resolved, setMode, accent, setAccent } = useTheme();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const isDark = resolved === 'dark';

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent | TouchEvent) => {
      const el = wrapRef.current;
      if (el && !el.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('touchstart', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('touchstart', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="theme-quick" ref={wrapRef}>
      <button
        type="button"
        className={`theme-switch ${isDark ? 'on' : ''}`}
        role="switch"
        aria-checked={isDark}
        aria-label={isDark ? 'Dark mode on — tap for light' : 'Light mode on — tap for dark'}
        onClick={() => setMode(isDark ? 'light' : 'dark')}
      >
        <span className="theme-switch-track">
          <span className="theme-switch-icon sun" aria-hidden>
            <IconSun size={13} />
          </span>
          <span className="theme-switch-icon moon" aria-hidden>
            <IconMoon size={13} />
          </span>
          <span className="theme-switch-knob" aria-hidden />
        </span>
      </button>

      <div className="accent-menu">
        <button
          type="button"
          className={`accent-trigger ${open ? 'open' : ''}`}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={menuId}
          aria-label="Accent color"
          onClick={() => setOpen((v) => !v)}
        >
          <IconPalette size={18} />
          <span
            className="accent-dot"
            style={{
              background: ACCENTS.find((a) => a.id === accent)?.light,
            }}
          />
        </button>

        {open ? (
          <div className="accent-dropdown" id={menuId} role="menu">
            <div className="accent-dropdown-label">Accent</div>
            <div className="accent-dropdown-swatches">
              {ACCENTS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={accent === a.id}
                  className={`swatch mini ${accent === a.id ? 'active' : ''}`}
                  style={{ background: `linear-gradient(145deg, ${a.dark}, ${a.light})` }}
                  title={a.label}
                  aria-label={a.label}
                  onClick={() => {
                    setAccent(a.id);
                    setOpen(false);
                  }}
                >
                  {accent === a.id ? <IconCheck size={12} /> : null}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
