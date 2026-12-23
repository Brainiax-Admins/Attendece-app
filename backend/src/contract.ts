export type EmployeeProfile={
  id:string;employeeCode:string;name:string;email:string;department:string|null;
  shift:{name:string;start:string;end:string;breakMinutes:number};
};
export type Session={accessToken:string;refreshToken:string;mustChangePassword:boolean;profile:EmployeeProfile};
export type Today={
  state:'ready'|'working'|'completed';
  attendanceDate:string;
  serverTime:string;
  checkIn:string|null;
  checkOut:string|null;
  arrivalLabel:string|null;
  workedMinutes:number;
  weekMinutes:number;
  monthLateDays:number;
  targetMinutes:number;
};
export type HistoryDay={
  date:string;
  status:'present'|'late'|'absent'|'holiday'|'missing'|'working';
  checkIn:string|null;
  checkOut:string|null;
  workedMinutes:number;
  lateMinutes:number;
};
export type Attestation=unknown;

/** Browser employee API surface. */
export type EmployeeApi={
  'POST /auth/login':{body:{identifier:string;password:string};response:Session};
  'POST /auth/refresh':{body:{refreshToken:string};response:Session};
  'POST /auth/change-password':{body:{currentPassword:string;newPassword:string};response:Session};
  'POST /auth/logout':{body:{}|undefined;response:void};
  'GET /me':{response:EmployeeProfile};
  'GET /attendance/eligibility':{response:{allowed:boolean;reason:string;reasonCode:'verified'|'outside_office'|'not_started';serverTime:string;challenge:string|null}};
  'POST /attendance/punch':{body:{type:'in'|'out';challenge:string};response:Today & {type:string;recordedAt:string}};
  'GET /attendance/today':{response:Today};
  'GET /attendance/history':{response:{days:HistoryDay[];totalMinutes:number;nextCursor?:string|null}};
};
