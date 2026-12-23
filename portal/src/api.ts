const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';

export type Dashboard = {
  date: string;
  stats: {
    totalEmployees: number;
    present: number;
    late: number;
    absent: number;
    working: number;
  };
  rows: Array<{
    employeeId: string;
    name: string;
    employeeCode: string;
    department: string;
    checkIn: string | null;
    checkOut: string | null;
    status: 'working' | 'present' | 'late' | 'absent';
    lateMinutes: number;
  }>;
  serverTime: string;
};

export type Employee = {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  department: string;
  shift: string;
  active: boolean;
  startDate: string;
};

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

const tokenKey = 'portal.accessToken';

export function loadToken() {
  try {
    return sessionStorage.getItem(tokenKey);
  } catch {
    return null;
  }
}

export function saveToken(token: string | null) {
  try {
    if (token) sessionStorage.setItem(tokenKey, token);
    else sessionStorage.removeItem(tokenKey);
  } catch {
    /* ignore */
  }
}

async function request<T>(path: string, opts: { method?: string; body?: unknown; token?: string | null } = {}): Promise<T> {
  if (!API_BASE) {
    throw new ApiError('configuration', 'Set VITE_API_BASE_URL to the portal API (e.g. http://127.0.0.1:3001).', 0);
  }
  const res = await fetch(`${API_BASE}${path}`, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers: {
      Accept: 'application/json',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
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

export const api = {
  configured: () => Boolean(API_BASE),
  login(password: string) {
    return request<{ accessToken: string; role: string; expiresInSeconds: number }>('/portal/login', {
      body: { password },
    });
  },
  me(token: string) {
    return request<{ role: string; label: string }>('/portal/me', { token });
  },
  dashboard(token: string, date?: string) {
    const q = date ? `?date=${encodeURIComponent(date)}` : '';
    return request<Dashboard>(`/portal/dashboard${q}`, { token });
  },
  employees(token: string) {
    return request<{ employees: Employee[] }>('/portal/employees', { token });
  },
  createEmployee(
    token: string,
    body: { code: string; name: string; email: string; department: string; shift?: string },
  ) {
    return request<Employee & { temporaryPassword: string }>('/portal/employees', { token, body });
  },
};
