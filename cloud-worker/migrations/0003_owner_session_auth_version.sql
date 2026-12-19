-- Owner session versioning: bump the Worker variable LUMI_OWNER_AUTH_VERSION
-- whenever the shared Owner password is rotated. Old sessions then fail closed.
ALTER TABLE lumi_account_sessions
  ADD COLUMN auth_version INTEGER NOT NULL DEFAULT 1 CHECK (auth_version >= 1);

INSERT OR IGNORE INTO lumi_schema_migrations (version)
VALUES ('0003_owner_session_auth_version');
