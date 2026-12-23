import type { Eligibility, MonthHistory, Profile, Today } from './api';

const profile: Profile = {
  id: 'preview',
  employeeCode: 'BRX-001',
  name: 'Ali Khan',
  email: 'ali@example.test',
  department: 'Operations',
  shift: { name: 'Day', start: '08:00', end: '17:00', breakMinutes: 60 },
};

let office = true;
let state: Today['state'] = 'ready';
let checkIn: string | null = null;
let checkOut: string | null = null;
let mustChangePassword = false;

function nowIso() {
  return new Date().toISOString();
}

export const preview = {
  get profile() {
    return profile;
  },
  get mustChangePassword() {
    return mustChangePassword;
  },
  set mustChangePassword(v: boolean) {
    mustChangePassword = v;
  },
  setOffice(on: boolean) {
    office = on;
  },
  isOffice() {
    return office;
  },
  eligibility(): Eligibility {
    if (!office) {
      return {
        allowed: false,
        reason: 'Connect to the office network to punch.',
        reasonCode: 'outside_office',
        serverTime: nowIso(),
        challenge: null,
      };
    }
    return {
      allowed: true,
      reason: 'On office network',
      reasonCode: 'verified',
      serverTime: nowIso(),
      challenge: 'preview-challenge-aaaaaaaaaaaaaaaaaaaaaa',
    };
  },
  today(): Today {
    const worked =
      checkIn && !checkOut
        ? Math.max(0, Math.floor((Date.now() - Date.parse(checkIn)) / 60000))
        : checkIn && checkOut
          ? Math.max(0, Math.floor((Date.parse(checkOut) - Date.parse(checkIn)) / 60000) - 60)
          : 0;
    return {
      state,
      attendanceDate: new Date().toISOString().slice(0, 10),
      serverTime: nowIso(),
      checkIn,
      checkOut,
      arrivalLabel: checkIn ? 'On time' : null,
      workedMinutes: worked,
      weekMinutes: worked + 1860,
      monthLateDays: 1,
      targetMinutes: 480,
    };
  },
  punch(type: 'in' | 'out') {
    if (!office) throw new Error('Connect to the office network to punch.');
    if (type === 'in') {
      if (state !== 'ready') throw new Error('Already punched in.');
      checkIn = nowIso();
      state = 'working';
    } else {
      if (state !== 'working') throw new Error('Check in first.');
      checkOut = nowIso();
      state = 'completed';
    }
    return preview.today();
  },
  history(month: string): MonthHistory {
    const [y, m] = month.split('-').map(Number);
    const days = [];
    for (let d = 1; d <= 12; d++) {
      const date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const weekend = new Date(Date.UTC(y, m - 1, d)).getUTCDay() % 6 === 0;
      days.push({
        date,
        status: weekend ? 'holiday' : d === 3 ? 'late' : d === 7 ? 'absent' : 'present',
        checkIn: weekend ? null : `${date}T03:05:00.000Z`,
        checkOut: weekend ? null : `${date}T12:02:00.000Z`,
        workedMinutes: weekend ? null : 480,
        lateMinutes: d === 3 ? 12 : 0,
      });
    }
    return { days, totalMinutes: days.reduce((s, x) => s + (x.workedMinutes ?? 0), 0) };
  },
  reset() {
    office = true;
    state = 'ready';
    checkIn = null;
    checkOut = null;
  },
};
