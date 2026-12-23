import type { DB } from './common.js';
import type { HistoryDay,Today } from './contract.js';

export type Clock = { now:Date; date:string; starts:Date; ends:Date; target:number; grace:number; break:number; startDate:string; schedule:number[] };
// In the off-duty interval for an overnight shift, the midpoint separates overtime
// for yesterday's shift from early arrivals for tonight's shift (e.g. 22–06 → 14:00).
export async function clock(db:DB,id:string,asOf?:Date):Promise<Clock> {
  const {rows:[r]}=await db.query(`WITH instant AS MATERIALIZED (SELECT date_trunc('milliseconds',coalesce($2::timestamptz,clock_timestamp())) AS n),
    local AS (SELECT n,n AT TIME ZONE 'Asia/Karachi' AS l,s.*,e.start_date FROM instant,employees e JOIN shifts s ON s.id=e.shift_id WHERE e.id=$1),
    day AS (SELECT *,l::date-CASE WHEN end_time<start_time AND l::time < end_time+(start_time-end_time)/2 THEN 1 ELSE 0 END AS d FROM local)
    SELECT n AS now,d::text AS date,(d+start_time) AT TIME ZONE 'Asia/Karachi' AS starts,
      (d+(end_time<start_time)::int+end_time) AT TIME ZONE 'Asia/Karachi' AS ends,
      break_minutes AS break,grace_minutes AS grace,start_date::text AS "startDate",working_days AS schedule FROM day`,[id,asOf??null]);
  return {...r,target:Math.max(0,Math.round((r.ends-r.starts)/60000)-r.break)};
}
export const minutesWorked = (start:Date,end:Date,rest:number)=>Math.max(0,Math.floor((+end-+start)/60000)-rest);
export function arrival(c:Clock) {
  const diff=+c.now-+c.starts;
  return diff<0?{label:'Early',late:0}:diff<=c.grace*60000?{label:'On time',late:0}:{label:'Late',late:Math.ceil(diff/60000)};
}
export async function dayRow(db:DB,id:string,date:string) {
  return (await db.query(`SELECT check_in,check_out,arrival_label,worked_minutes,late_minutes,break_minutes,target_minutes
    FROM attendance_days WHERE employee_id=$1 AND attendance_date=$2`,[id,date])).rows[0];
}
export async function today(db:DB,id:string,c:Clock):Promise<Today> {
  const d=await dayRow(db,id,c.date);
  const {rows:[totals]}=await db.query(`SELECT
    coalesce(sum(worked_minutes) FILTER(WHERE attendance_date>=date_trunc('week',$2::date)::date AND attendance_date<$2),0)::int AS week,
    count(*) FILTER(WHERE attendance_date>=date_trunc('month',$2::date)::date AND arrival_label='Late')::int AS late
    FROM attendance_days WHERE employee_id=$1 AND attendance_date BETWEEN least(date_trunc('week',$2::date),date_trunc('month',$2::date))::date AND $2`,[id,c.date]);
  const workedMinutes=d?(d.check_out?d.worked_minutes:minutesWorked(d.check_in,c.now,d.break_minutes)):0;
  return {state:!d?'ready':d.check_out?'completed':'working',serverTime:c.now.toISOString(),attendanceDate:c.date,
    checkIn:d?.check_in?.toISOString()??null,checkOut:d?.check_out?.toISOString()??null,arrivalLabel:d?.arrival_label??null,
    workedMinutes,weekMinutes:totals.week+workedMinutes,monthLateDays:totals.late,targetMinutes:d?.target_minutes??c.target};
}
export async function history(db:DB,id:string,month:string,c:Clock) {
  const {rows}=await db.query(`SELECT g::date::text AS date,d.check_in,d.check_out,d.late_minutes,d.worked_minutes,d.break_minutes,
    extract(isodow FROM g)::int AS dow,h.date IS NOT NULL AS holiday FROM
    generate_series(greatest($1::date,$3::date),least(($1::date+interval '1 month - 1 day')::date,$4::date),interval '1 day') g
    LEFT JOIN attendance_days d ON d.employee_id=$2 AND d.attendance_date=g::date LEFT JOIN holidays h ON h.date=g::date ORDER BY g`,[month+'-01',id,c.startDate,c.date]);
  const days:HistoryDay[]=[];
  let totalMinutes=0;
  for(const d of rows) {
    let status:HistoryDay['status'],workedMinutes=0;
    if(d.check_in) {
      status=d.check_out?(d.late_minutes?'late':'present'):d.date===c.date?'working':'missing';
      workedMinutes=d.check_out?d.worked_minutes:status==='working'?minutesWorked(d.check_in,c.now,d.break_minutes):0;
    } else if(d.holiday || !c.schedule.includes(d.dow)) status='holiday';
    else if(d.date===c.date && c.now<c.ends) continue; // not absent until the shift has finished
    else status='absent';
    totalMinutes+=workedMinutes;
    days.push({date:d.date,status,checkIn:d.check_in?.toISOString()??null,checkOut:d.check_out?.toISOString()??null,workedMinutes,lateMinutes:d.late_minutes??0});
  }
  return {days,totalMinutes};
}
