-- Browser-only attendance: punches may omit a hardware device.
ALTER TABLE attendance.punch_events DROP CONSTRAINT IF EXISTS punch_events_employee_id_device_id_fkey;
ALTER TABLE attendance.punch_events ALTER COLUMN device_id DROP NOT NULL;
ALTER TABLE attendance.punch_events
  ADD CONSTRAINT punch_events_device_fk
  FOREIGN KEY (employee_id, device_id) REFERENCES attendance.devices(employee_id, id)
  DEFERRABLE INITIALLY IMMEDIATE;
-- Keep FK only when device_id is present (Postgres still allows NULL with composite FK).
