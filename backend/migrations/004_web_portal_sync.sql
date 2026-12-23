-- Safari/PWA devices + portal realtime feed support.
ALTER TABLE attendance.devices DROP CONSTRAINT IF EXISTS devices_platform_check;
ALTER TABLE attendance.devices ADD CONSTRAINT devices_platform_check CHECK (platform IN ('android','ios','web'));

CREATE TABLE attendance.webauthn_credentials (
  device_id uuid PRIMARY KEY REFERENCES attendance.devices(id),
  credential_id text NOT NULL UNIQUE,
  public_key text NOT NULL,
  sign_count bigint NOT NULL DEFAULT 0 CHECK (sign_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER touch_webauthn BEFORE UPDATE ON attendance.webauthn_credentials
  FOR EACH ROW EXECUTE FUNCTION attendance.touch_updated();
GRANT SELECT, INSERT(device_id,credential_id,public_key,sign_count), UPDATE(sign_count)
  ON attendance.webauthn_credentials TO attendance_runtime;
