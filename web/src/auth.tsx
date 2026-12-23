import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  api,
  ApiError,
  loadSession,
  saveSession,
  type Profile,
  type Session,
} from './api';
import { preview } from './preview';

type AuthState = {
  session: Session | null;
  previewMode: boolean;
  busy: boolean;
  error: string | null;
  login: (id: string, password: string) => Promise<void>;
  startPreview: () => void;
  exitPreview: () => void;
  changePassword: (current: string, next: string) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
  profile: Profile | null;
};

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => loadSession());
  const [previewMode, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
      throw e;
    } finally {
      setBusy(false);
    }
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      session,
      previewMode,
      busy,
      error,
      profile: previewMode ? preview.profile : session?.profile ?? null,
      clearError: () => setError(null),
      startPreview: () => {
        saveSession(null);
        setSession(null);
        setPreview(true);
        setError(null);
      },
      exitPreview: () => setPreview(false),
      login: (identifier, password) =>
        run(async () => {
          if (!api.configured()) {
            throw new ApiError(
              'configuration',
              'Live API is not configured yet. Use Try preview, or set VITE_API_BASE_URL.',
              0,
            );
          }
          const next = await api.login(identifier, password);
          saveSession(next);
          setSession(next);
          setPreview(false);
        }),
      changePassword: (currentPassword, newPassword) =>
        run(async () => {
          if (previewMode) {
            preview.mustChangePassword = false;
            return;
          }
          const next = await api.changePassword(currentPassword, newPassword);
          saveSession({ ...loadSession()!, ...next });
          setSession(loadSession());
        }),
      logout: () =>
        run(async () => {
          if (previewMode) {
            setPreview(false);
            return;
          }
          await api.logout();
          setSession(null);
        }),
    }),
    [session, previewMode, busy, error, run],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('AuthProvider missing');
  return v;
}
