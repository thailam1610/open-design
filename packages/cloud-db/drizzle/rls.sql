-- Defence-in-depth row-level security policies.
--
-- The app layer always sets the tenant via:
--   SET LOCAL app.current_workspace = '<uuid>';
--   SET LOCAL app.current_user      = '<uuid>';
--
-- Within a transaction these GUCs gate every read/write through RLS.
-- Even if app code forgets to add a WHERE clause, RLS prevents cross-
-- tenant leakage.

-- Helper functions ------------------------------------------------

CREATE OR REPLACE FUNCTION app_current_workspace()
RETURNS uuid
LANGUAGE sql STABLE
AS $$ SELECT NULLIF(current_setting('app.current_workspace', true), '')::uuid $$;

CREATE OR REPLACE FUNCTION app_current_user()
RETURNS uuid
LANGUAGE sql STABLE
AS $$ SELECT NULLIF(current_setting('app.current_user', true), '')::uuid $$;

-- Policies --------------------------------------------------------

ALTER TABLE workspaces        ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships       ENABLE ROW LEVEL SECURITY;
ALTER TABLE invites           ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects          ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations     ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages          ENABLE ROW LEVEL SECURITY;
ALTER TABLE runners           ENABLE ROW LEVEL SECURITY;
ALTER TABLE runner_jobs       ENABLE ROW LEVEL SECURITY;
ALTER TABLE artifacts         ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys          ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log         ENABLE ROW LEVEL SECURITY;

CREATE POLICY workspaces_isolation ON workspaces
  USING (id = app_current_workspace());

CREATE POLICY memberships_isolation ON memberships
  USING (workspace_id = app_current_workspace());

CREATE POLICY invites_isolation ON invites
  USING (workspace_id = app_current_workspace());

CREATE POLICY projects_isolation ON projects
  USING (workspace_id = app_current_workspace());

CREATE POLICY conversations_isolation ON conversations
  USING (workspace_id = app_current_workspace());

CREATE POLICY messages_isolation ON messages
  USING (workspace_id = app_current_workspace());

CREATE POLICY runners_isolation ON runners
  USING (workspace_id = app_current_workspace());

CREATE POLICY runner_jobs_isolation ON runner_jobs
  USING (workspace_id = app_current_workspace());

CREATE POLICY artifacts_isolation ON artifacts
  USING (workspace_id = app_current_workspace());

CREATE POLICY api_keys_isolation ON api_keys
  USING (workspace_id = app_current_workspace());

CREATE POLICY audit_log_isolation ON audit_log
  USING (workspace_id IS NULL OR workspace_id = app_current_workspace());
