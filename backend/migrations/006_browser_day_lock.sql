-- One browser/device may serve only one employee's punches per attendance day.
CREATE TABLE attendance.browser_day_locks (
  browser_hash text NOT NULL,
  attendance_date date NOT NULL,
  employee_id uuid NOT NULL REFERENCES attendance.employees(id),
  locked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (browser_hash, attendance_date)
);
CREATE INDEX browser_day_locks_employee_day ON attendance.browser_day_locks(employee_id, attendance_date);
GRANT SELECT, INSERT(browser_hash, attendance_date, employee_id), UPDATE(employee_id, locked_at)
  ON attendance.browser_day_locks TO attendance_runtime;
