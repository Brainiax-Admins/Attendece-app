import { randomUUID } from 'node:crypto';

export type PortalEmployee = {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  department: string;
  shift: string;
  active: boolean;
  startDate: string;
};

export type PunchStatus = 'working' | 'present' | 'late' | 'absent';

export type DashboardRow = {
  employeeId: string;
  name: string;
  employeeCode: string;
  department: string;
  checkIn: string | null;
  checkOut: string | null;
  status: PunchStatus;
  lateMinutes: number;
};

export type DashboardStats = {
  totalEmployees: number;
  present: number;
  late: number;
  absent: number;
  working: number;
};

export type Dashboard = {
  date: string;
  stats: DashboardStats;
  rows: DashboardRow[];
  serverTime: string;
};

export type CreateEmployeeInput = {
  code: string;
  name: string;
  email: string;
  department: string;
  shift?: string;
};

export type PortalStore = {
  listEmployees(): Promise<PortalEmployee[]>;
  createEmployee(input: CreateEmployeeInput): Promise<PortalEmployee & { temporaryPassword: string }>;
  dashboard(date: string): Promise<Dashboard>;
};

type DayPunch = { checkIn: string | null; checkOut: string | null; lateMinutes: number };

function todayKarachi() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function isoAt(date: string, hh: number, mm: number) {
  // Store as ISO; UI formats locally. Treat as Karachi wall time ≈ UTC+5.
  const utc = Date.UTC(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)) - 1,
    Number(date.slice(8, 10)),
    hh - 5,
    mm,
  );
  return new Date(utc).toISOString();
}

const seedEmployees: Array<Omit<PortalEmployee, 'id' | 'active' | 'startDate'> & { late?: number; inH?: number; inM?: number; outH?: number; outM?: number; noPunch?: boolean }> = [
  { employeeCode: 'BRX-001', name: 'Ali Khan', email: 'ali@brx.example', department: 'Operations', shift: 'Day', inH: 7, inM: 52 },
  { employeeCode: 'BRX-002', name: 'Sara Ahmed', email: 'sara@brx.example', department: 'Finance', shift: 'Day', inH: 8, inM: 1, outH: 17, outM: 2 },
  { employeeCode: 'BRX-003', name: 'Hassan Raza', email: 'hassan@brx.example', department: 'Engineering', shift: 'Day', inH: 8, inM: 26, late: 21 },
  { employeeCode: 'BRX-004', name: 'Fatima Noor', email: 'fatima@brx.example', department: 'HR', shift: 'Day', inH: 7, inM: 58 },
  { employeeCode: 'BRX-005', name: 'Usman Ali', email: 'usman@brx.example', department: 'Operations', shift: 'Day', noPunch: true },
  { employeeCode: 'BRX-006', name: 'Ayesha Malik', email: 'ayesha@brx.example', department: 'Sales', shift: 'Day', inH: 8, inM: 14, late: 9 },
  { employeeCode: 'BRX-007', name: 'Bilal Sheikh', email: 'bilal@brx.example', department: 'Engineering', shift: 'Day', inH: 7, inM: 49, outH: 16, outM: 55 },
  { employeeCode: 'BRX-008', name: 'Nadia Iqbal', email: 'nadia@brx.example', department: 'Finance', shift: 'Day', inH: 8, inM: 4 },
  { employeeCode: 'BRX-009', name: 'Omar Farooq', email: 'omar@brx.example', department: 'Operations', shift: 'Day', noPunch: true },
  { employeeCode: 'BRX-010', name: 'Hira Zaidi', email: 'hira@brx.example', department: 'Marketing', shift: 'Day', inH: 7, inM: 55 },
];

/** In-memory portal backbone until Postgres is wired. */
export function createMockPortalStore(): PortalStore {
  const employees: PortalEmployee[] = seedEmployees.map((s) => ({
    id: randomUUID(),
    employeeCode: s.employeeCode,
    name: s.name,
    email: s.email,
    department: s.department,
    shift: s.shift,
    active: true,
    startDate: '2024-01-01',
  }));

  const punches = new Map<string, Map<string, DayPunch>>();
  const today = todayKarachi();

  for (let i = 0; i < seedEmployees.length; i++) {
    const s = seedEmployees[i];
    const emp = employees[i];
    if (s.noPunch) continue;
    const day = new Map<string, DayPunch>();
    day.set(today, {
      checkIn: isoAt(today, s.inH ?? 8, s.inM ?? 0),
      checkOut: s.outH != null ? isoAt(today, s.outH, s.outM ?? 0) : null,
      lateMinutes: s.late ?? 0,
    });
    punches.set(emp.id, day);
  }

  return {
    async listEmployees() {
      return employees.slice().sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));
    },

    async createEmployee(input) {
      const code = input.code.trim();
      if (employees.some((e) => e.employeeCode.toLowerCase() === code.toLowerCase())) {
        throw Object.assign(new Error('Employee code already exists'), { code: 'CONFLICT' });
      }
      if (employees.some((e) => e.email.toLowerCase() === input.email.trim().toLowerCase())) {
        throw Object.assign(new Error('Email already exists'), { code: 'CONFLICT' });
      }
      const row: PortalEmployee = {
        id: randomUUID(),
        employeeCode: code,
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        department: input.department.trim(),
        shift: input.shift?.trim() || 'Day',
        active: true,
        startDate: todayKarachi(),
      };
      employees.push(row);
      const temporaryPassword = `Temp-${randomUUID().slice(0, 10)}!`;
      return { ...row, temporaryPassword };
    },

    async dashboard(date: string) {
      const active = employees.filter((e) => e.active);
      const rows: DashboardRow[] = active.map((e) => {
        const punch = punches.get(e.id)?.get(date);
        if (!punch?.checkIn) {
          return {
            employeeId: e.id,
            name: e.name,
            employeeCode: e.employeeCode,
            department: e.department,
            checkIn: null,
            checkOut: null,
            status: 'absent',
            lateMinutes: 0,
          };
        }
        const late = punch.lateMinutes > 0;
        const working = !punch.checkOut;
        let status: PunchStatus = 'present';
        if (working) status = late ? 'late' : 'working';
        else if (late) status = 'late';
        return {
          employeeId: e.id,
          name: e.name,
          employeeCode: e.employeeCode,
          department: e.department,
          checkIn: punch.checkIn,
          checkOut: punch.checkOut,
          status,
          lateMinutes: punch.lateMinutes,
        };
      });

      rows.sort((a, b) => a.name.localeCompare(b.name));
      const present = rows.filter((r) => r.status === 'present' || r.status === 'working' || r.status === 'late').length;
      const late = rows.filter((r) => r.lateMinutes > 0 && r.checkIn).length;
      const absent = rows.filter((r) => r.status === 'absent').length;
      const working = rows.filter((r) => r.status === 'working' || (r.checkIn && !r.checkOut)).length;

      return {
        date,
        stats: {
          totalEmployees: active.length,
          present,
          late,
          absent,
          working,
        },
        rows,
        serverTime: new Date().toISOString(),
      };
    },
  };
}
