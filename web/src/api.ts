const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';

export type Profile = {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  department: string | null;
  shift: { name: string; start: string; end: string; breakMinutes: number };
};

export type Session = {
  accessToken: string;
  refreshToken: string;
  mustChangePassword: boolean;
  profile: Profile;
};

export type Eligibility = {
  allowed: boolean;
  reason: string;
  reasonCode: 'verified' | 'outside_office' | 'not_started' | string;
  serverTime: string;
  challenge: string | null;
};

export type Today = {
  state: 'ready' | 'working' | 'completed';
  attendanceDate: string;
  serverTime: string;
  checkIn: string | null;
  checkOut: string | null;
  arrivalLabel: string | null;
  workedMinutes: number;
  weekMinutes: number;
  monthLateDays: number;
  targetMinutes: number;
};

export type HistoryDay = {
  date: string;
  status: string;
  checkIn: string | null;
  checkOut: string | null;
  workedMinutes: number | null;
  lateMinutes: number | null;
};

export type MonthHistory = { days: HistoryDay[]; totalMinutes: number };

type ErrorBody = { error?: { code?: string; message?: string } };

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

let session: Session | null = null;
let refreshing: Promise<void> | null = null;

const storageKey = 'attendance.session';
const browserKey = 'attendance.browserId';

export function loadSession(): Session | null {
  if (session) return session;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    session = JSON.parse(raw) as Session;
    return session;
  } catch {
    return null;
  }
}

export function saveSession(next: Session | null) {
  session = next;
  if (next) localStorage.setItem(storageKey, JSON.stringify(next));
  else localStorage.removeItem(storageKey);
}

function uuid() {
  return crypto.randomUUID();
}

/** Stable per-browser id used to stop buddy-punching on the same phone/PC for the day. */
export function browserId(): string {
  try {
    const existing = localStorage.getItem(browserKey);
    if (existing && /^[0-9a-f-]{36}$/i.test(existing)) return existing;
  } catch {
    /* private mode / blocked storage */
  }
  const id = uuid();
  try {
    localStorage.setItem(browserKey, id);
  } catch {
    /* still send ephemeral id for this tab */
  }
  return id;
}

async function request<T>(
  path: string,
  opts: { method?: string; body?: unknown; token?: string; key?: string } = {},
): Promise<T> {
  if (!API_BASE) {
    throw new ApiError(
      'configuration',
      'API URL is not configured. Set VITE_API_BASE_URL for live punches, or use Preview.',
      0,
    );
  }
  const res = await fetch(`${API_BASE}${path}`, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers: {
      Accept: 'application/json',
      'X-Browser-Id': browserId(),
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.key ? { 'Idempotency-Key': opts.key } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => ({}))) as T & ErrorBody;
  if (!res.ok) {
    throw new ApiError(
      data.error?.code ?? `http_${res.status}`,
      data.error?.message ?? `Request failed (${res.status})`,
      res.status,
    );
  }
  return data;
}

async function refresh() {
  const current = loadSession();
  if (!current) throw new ApiError('SESSION_EXPIRED', 'Please sign in again.', 401);
  const next = await request<Session>('/auth/refresh', {
    body: { refreshToken: current.refreshToken },
  });
  saveSession({ ...current, ...next, profile: next.profile ?? current.profile });
}

async function auth<T>(path: string, body?: unknown, key?: string): Promise<T> {
  const current = loadSession();
  if (!current) throw new ApiError('SESSION_EXPIRED', 'Please sign in again.', 401);
  try {
    return await request<T>(path, { body, token: current.accessToken, key });
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401) throw e;
  }
  refreshing ??= refresh().finally(() => {
    refreshing = null;
  });
  await refreshing;
  const again = loadSession();
  if (!again) throw new ApiError('SESSION_EXPIRED', 'Please sign in again.', 401);
  return request<T>(path, { body, token: again.accessToken, key });
}

export const api = {
  configured: () => Boolean(API_BASE),
  login(identifier: string, password: string) {
    const id = browserId();
    return request<Session>('/auth/login', { body: { identifier, password, browserId: id } });
  },
  changePassword(currentPassword: string, newPassword: string) {
    return auth<Session>('/auth/change-password', { currentPassword, newPassword });
  },
  async logout() {
    try {
      await auth('/auth/logout', {});
    } finally {
      saveSession(null);
    }
  },
  me() {
    return auth<Profile>('/me');
  },
  eligibility() {
    return auth<Eligibility>('/attendance/eligibility');
  },
  today() {
    return auth<Today>('/attendance/today');
  },
  history(month: string) {
    return auth<MonthHistory>(`/attendance/history?month=${encodeURIComponent(month)}`);
  },
  punch(type: 'in' | 'out', challenge: string) {
    return auth<Today & { type: string; recordedAt: string }>(
      '/attendance/punch',
      { type, challenge },
      uuid(),
    );
  },
};
