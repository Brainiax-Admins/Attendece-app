-- HR portal creates employee accounts through the restricted API login.
GRANT INSERT(employee_code,full_name,email,department,shift_id,password_hash,start_date)
  ON attendance.employees TO attendance_runtime;
