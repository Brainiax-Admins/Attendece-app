-- Run as the migration owner, never as the HTTP service login.
CREATE ROLE attendance_runtime NOLOGIN;
CREATE SCHEMA attendance;
REVOKE ALL ON SCHEMA attendance FROM PUBLIC;
GRANT USAGE ON SCHEMA attendance TO attendance_runtime;
SET LOCAL search_path = attendance, pg_catalog;

CREATE TABLE shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text UNIQUE NOT NULL,
  start_time time(0) NOT NULL, end_time time(0) NOT NULL CHECK(end_time <> start_time),
  break_minutes smallint NOT NULL DEFAULT 0 CHECK(break_minutes BETWEEN 0 AND 720),
  grace_minutes smallint NOT NULL DEFAULT 5 CHECK(grace_minutes BETWEEN 0 AND 180),
  working_days smallint[] NOT NULL DEFAULT '{1,2,3,4,5}' CHECK(working_days <@ ARRAY[1,2,3,4,5,6,7]::smallint[]),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO shifts(name,start_time,end_time,break_minutes) VALUES ('Day','08:00','17:00',60);
CREATE TABLE employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), employee_code text NOT NULL CHECK(employee_code !~ '@' AND length(employee_code) > 0),
  full_name text NOT NULL, email text NOT NULL CHECK(position('@' in email)>1), department text NOT NULL DEFAULT '',
  shift_id uuid NOT NULL REFERENCES shifts, start_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Karachi')::date,
  password_hash text NOT NULL, must_change_password boolean NOT NULL DEFAULT true, is_active boolean NOT NULL DEFAULT true,
  failed_logins integer NOT NULL DEFAULT 0, locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX employee_code_ci ON employees(lower(employee_code));
CREATE UNIQUE INDEX employee_email_ci ON employees(lower(email));
CREATE TABLE devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), employee_id uuid NOT NULL REFERENCES employees, public_key text NOT NULL,
  key_hash text NOT NULL UNIQUE, platform text NOT NULL CHECK(platform IN ('android','ios')), model text NOT NULL,
  status text NOT NULL CHECK(status IN ('active','pending','revoked')),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(employee_id,id)
);
CREATE UNIQUE INDEX single_active_device ON devices(employee_id) WHERE status='active';
CREATE TABLE office_networks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), label text NOT NULL, cidr cidr UNIQUE NOT NULL, is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE holidays (
  date date PRIMARY KEY, name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE session_families (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), employee_id uuid NOT NULL REFERENCES employees, key_hash text NOT NULL,
  revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX session_owner ON session_families(employee_id);
CREATE TABLE refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), family_id uuid NOT NULL REFERENCES session_families,
  token_hash bytea NOT NULL UNIQUE, expires_at timestamptz NOT NULL, spent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX refresh_family ON refresh_tokens(family_id);
CREATE TABLE punch_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  employee_id uuid NOT NULL REFERENCES employees, device_id uuid NOT NULL, event_type text NOT NULL CHECK(event_type IN ('in','out')),
  FOREIGN KEY(employee_id, device_id) REFERENCES devices(employee_id,id),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(), source_ip inet NOT NULL, attendance_date date NOT NULL,
  prev_hash bytea, row_hash bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(employee_id,attendance_date,event_type)
);
CREATE INDEX punches_employee_time ON punch_events(employee_id,occurred_at DESC);
CREATE INDEX punches_chain ON punch_events(employee_id,seq DESC);
CREATE INDEX punches_date ON punch_events(attendance_date);
CREATE FUNCTION event_digest(bytea,uuid,text,timestamptz,inet,date,uuid) RETURNS bytea
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
  SELECT sha256(convert_to(jsonb_build_array(encode($1,'hex'),$2,$3,to_char($4 AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),host($5),to_char($6,'YYYY-MM-DD'),$7)::text,'UTF8'))
$$;
CREATE FUNCTION chain_insert() RETURNS trigger LANGUAGE plpgsql SET search_path=attendance, pg_catalog AS $$
BEGIN
  PERFORM 1 FROM employees WHERE id=NEW.employee_id FOR UPDATE;
  SELECT row_hash INTO NEW.prev_hash FROM punch_events WHERE employee_id=NEW.employee_id ORDER BY seq DESC LIMIT 1;
  NEW.row_hash := event_digest(NEW.prev_hash, NEW.employee_id, NEW.event_type, NEW.occurred_at, NEW.source_ip, NEW.attendance_date, NEW.device_id);
  RETURN NEW;
END $$;
CREATE TRIGGER chain BEFORE INSERT ON punch_events FOR EACH ROW EXECUTE FUNCTION chain_insert();
CREATE FUNCTION reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'immutable ledger'; END $$;
CREATE TRIGGER immutable_events BEFORE UPDATE OR DELETE OR TRUNCATE ON punch_events FOR EACH STATEMENT EXECUTE FUNCTION reject_mutation();
CREATE TABLE attendance_days (
  employee_id uuid NOT NULL REFERENCES employees, attendance_date date NOT NULL,
  check_in timestamptz NOT NULL, check_out timestamptz CHECK(check_out >= check_in),
  arrival_label text NOT NULL CHECK(arrival_label IN ('Early','On time','Late')),
  late_minutes int NOT NULL CHECK(late_minutes >= 0), worked_minutes int NOT NULL DEFAULT 0 CHECK(worked_minutes >= 0),
  overtime_minutes int NOT NULL DEFAULT 0 CHECK(overtime_minutes >= 0),
  break_minutes smallint NOT NULL, target_minutes smallint NOT NULL, -- snapshot shift policy at check-in
  PRIMARY KEY(employee_id,attendance_date),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX attendance_by_date ON attendance_days(attendance_date,arrival_label);
CREATE TABLE punch_receipts (
  employee_id uuid NOT NULL REFERENCES employees, request_id uuid NOT NULL, request_hash text NOT NULL,
  response jsonb NOT NULL, PRIMARY KEY(employee_id,request_id),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, employee_id uuid REFERENCES employees, action text NOT NULL, ip inet,
  details jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_time ON audit_logs(created_at DESC);
CREATE TRIGGER immutable_audit BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_logs FOR EACH STATEMENT EXECUTE FUNCTION reject_mutation();
CREATE FUNCTION touch_updated() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at=now(); RETURN NEW; END $$;
DO $$ DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['shifts','employees','devices','office_networks','holidays','session_families','refresh_tokens','attendance_days'] LOOP
    EXECUTE format('CREATE TRIGGER touch BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION touch_updated()',t);
  END LOOP;
END $$;
CREATE FUNCTION revoke_changed_account() RETURNS trigger LANGUAGE plpgsql SET search_path=attendance,pg_catalog AS $$
BEGIN
  UPDATE session_families SET revoked_at=now() WHERE employee_id=NEW.id AND revoked_at IS NULL;
  RETURN NEW;
END $$;
CREATE TRIGGER credentials_changed AFTER UPDATE ON employees FOR EACH ROW
WHEN (OLD.password_hash IS DISTINCT FROM NEW.password_hash OR OLD.is_active IS DISTINCT FROM NEW.is_active OR (NOT OLD.must_change_password AND NEW.must_change_password))
EXECUTE FUNCTION revoke_changed_account();
CREATE FUNCTION revoke_changed_device() RETURNS trigger LANGUAGE plpgsql SET search_path=attendance,pg_catalog AS $$
BEGIN
  UPDATE session_families SET revoked_at=now() WHERE employee_id=OLD.employee_id AND revoked_at IS NULL;
  RETURN NULL;
END $$;
CREATE TRIGGER device_changed AFTER UPDATE OF status,key_hash,public_key OR DELETE ON devices FOR EACH ROW EXECUTE FUNCTION revoke_changed_device();
-- Do not hand out table-level write or DDL rights. No rights to insert an active network/user/shift.
GRANT SELECT ON shifts,employees,devices,office_networks,holidays,session_families,refresh_tokens,punch_events,attendance_days,punch_receipts TO attendance_runtime;
GRANT UPDATE(password_hash,must_change_password,failed_logins,locked_until) ON employees TO attendance_runtime;
GRANT INSERT(employee_id,public_key,key_hash,platform,model,status) ON devices TO attendance_runtime;
GRANT INSERT(employee_id,key_hash),UPDATE(revoked_at) ON session_families TO attendance_runtime;
GRANT INSERT(family_id,token_hash,expires_at),UPDATE(spent_at) ON refresh_tokens TO attendance_runtime;
GRANT INSERT(employee_id,device_id,event_type,source_ip,attendance_date,occurred_at) ON punch_events TO attendance_runtime;
GRANT INSERT ON attendance_days,punch_receipts TO attendance_runtime;
GRANT UPDATE(check_out,worked_minutes,overtime_minutes) ON attendance_days TO attendance_runtime;
GRANT INSERT(employee_id,action,ip,details) ON audit_logs TO attendance_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA attendance TO attendance_runtime;
