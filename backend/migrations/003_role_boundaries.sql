-- Dedicated attendance database; do not allow API logins to shadow relations/functions.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
DO $$ BEGIN
  EXECUTE format('REVOKE TEMPORARY, CREATE ON DATABASE %I FROM PUBLIC',current_database());
END $$;
