CREATE TABLE attendance.apple_keys (
  device_id uuid PRIMARY KEY REFERENCES attendance.devices, key_id text NOT NULL UNIQUE,
  public_key text NOT NULL, sign_count bigint NOT NULL CHECK(sign_count>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER touch BEFORE UPDATE ON attendance.apple_keys FOR EACH ROW EXECUTE FUNCTION attendance.touch_updated();
GRANT SELECT, INSERT(device_id,key_id,public_key,sign_count),UPDATE(sign_count) ON attendance.apple_keys TO attendance_runtime;
