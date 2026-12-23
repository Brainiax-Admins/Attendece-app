import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type ColorMode = 'light' | 'dark' | 'system';
export type AccentId = 'teal' | 'ocean' | 'emerald' | 'amber' | 'coral' | 'slate';

export const ACCENTS: Array<{
  id: AccentId;
  label: string;
  light: string;
  dark: string;
}> = [
  { id: 'teal', label: 'Teal', light: '#0d9488', dark: '#2dd4bf' },
  { id: 'ocean', label: 'Ocean', light: '#0284c7', dark: '#38bdf8' },
  { id: 'emerald', label: 'Emerald', light: '#059669', dark: '#34d399' },
  { id: 'amber', label: 'Amber', light: '#d97706', dark: '#fbbf24' },
  { id: 'coral', label: 'Coral', light: '#e11d48', dark: '#fb7185' },
  { id: 'slate', label: 'Slate', light: '#475569', dark: '#94a3b8' },
];

const modeKey = 'attendance.colorMode';
const accentKey = 'attendance.accent';

type ThemeState = {
  mode: ColorMode;
  accent: AccentId;
  resolved: 'light' | 'dark';
  setMode: (mode: ColorMode) => void;
  setAccent: (accent: AccentId) => void;
};

const Ctx = createContext<ThemeState | null>(null);

function readMode(): ColorMode {
  try {
    const v = localStorage.getItem(modeKey);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch {
    /* ignore */
  }
  return 'system';
}

function readAccent(): AccentId {
  try {
    const v = localStorage.getItem(accentKey);
    if (ACCENTS.some((a) => a.id === v)) return v as AccentId;
  } catch {
    /* ignore */
  }
  return 'teal';
}

function systemDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ColorMode>(() =>
    typeof window === 'undefined' ? 'system' : readMode(),
  );
  const [accent, setAccentState] = useState<AccentId>(() =>
    typeof window === 'undefined' ? 'teal' : readAccent(),
  );
  const [systemIsDark, setSystemIsDark] = useState(() =>
    typeof window === 'undefined' ? true : systemDark(),
  );

  const resolved: 'light' | 'dark' =
    mode === 'system' ? (systemIsDark ? 'dark' : 'light') : mode;

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setSystemIsDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.dataset.accent = accent;
    root.style.colorScheme = resolved;
    const meta = document.querySelector('meta[name="theme-color"]');
    const accentMeta = ACCENTS.find((a) => a.id === accent);
    if (meta && accentMeta) {
      meta.setAttribute('content', resolved === 'dark' ? '#0b1220' : '#f4f7fb');
    }
  }, [resolved, accent]);

  const setMode = useCallback((next: ColorMode) => {
    setModeState(next);
    try {
      localStorage.setItem(modeKey, next);
    } catch {
      /* ignore */
    }
  }, []);

  const setAccent = useCallback((next: AccentId) => {
    setAccentState(next);
    try {
      localStorage.setItem(accentKey, next);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo(
    () => ({ mode, accent, resolved, setMode, setAccent }),
    [mode, accent, resolved, setMode, setAccent],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useTheme requires ThemeProvider');
  return ctx;
}
