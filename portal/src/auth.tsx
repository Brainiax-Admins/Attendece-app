import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, ApiError, loadToken, saveToken } from './api';

type AuthState = {
  token: string | null;
  ready: boolean;
  busy: boolean;
  error: string | null;
  login: (password: string) => Promise<void>;
  logout: () => void;
  clearError: () => void;
};

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const existing = loadToken();
    if (!existing) {
      setReady(true);
      return;
    }
    void api
      .me(existing)
      .then(() => setToken(existing))
      .catch(() => saveToken(null))
      .finally(() => setReady(true));
  }, []);

  const login = useCallback(async (password: string) => {
    setBusy(true);
    setError(null);
    try {
      const session = await api.login(password);
      saveToken(session.accessToken);
      setToken(session.accessToken);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Sign-in failed.');
      throw e;
    } finally {
      setBusy(false);
    }
  }, []);

  const logout = useCallback(() => {
    saveToken(null);
    setToken(null);
  }, []);

  const value = useMemo(
    () => ({
      token,
      ready,
      busy,
      error,
      login,
      logout,
      clearError: () => setError(null),
    }),
    [token, ready, busy, error, login, logout],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth requires AuthProvider');
  return ctx;
}
