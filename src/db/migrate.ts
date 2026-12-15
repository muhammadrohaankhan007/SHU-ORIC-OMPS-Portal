import { execRawSql } from "./index";

export const PHASE1_MIGRATION_SQL = `
CREATE TABLE IF NOT EXISTS institutions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  short_name VARCHAR(64) NOT NULL,
  city VARCHAR(120) NOT NULL DEFAULT 'Karachi',
  country VARCHAR(120) NOT NULL DEFAULT 'Pakistan',
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Karachi',
  currency VARCHAR(16) NOT NULL DEFAULT 'PKR',
  primary_color VARCHAR(32) NOT NULL DEFAULT '#0F2744',
  accent_color VARCHAR(32) NOT NULL DEFAULT '#0D9488',
  logo_url TEXT,
  settings_json JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  faculty_name VARCHAR(200) NOT NULL,
  department_name VARCHAR(200) NOT NULL,
  code VARCHAR(32) NOT NULL,
  head_user_id UUID,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(institution_id, code)
);

CREATE TABLE IF NOT EXISTS roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  slug VARCHAR(64) NOT NULL,
  name VARCHAR(128) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_external BOOLEAN NOT NULL DEFAULT FALSE,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  hierarchy_level INTEGER NOT NULL DEFAULT 50,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(institution_id, slug)
);

CREATE TABLE IF NOT EXISTS permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module VARCHAR(64) NOT NULL,
  action VARCHAR(64) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  UNIQUE(module, action)
);

CREATE TABLE IF NOT EXISTS role_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  scope VARCHAR(32) NOT NULL DEFAULT 'own',
  UNIQUE(role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  reports_to_id UUID,
  employee_id VARCHAR(64),
  full_name VARCHAR(200) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  designation VARCHAR(200) NOT NULL DEFAULT '',
  phone VARCHAR(64),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  reset_token_hash TEXT,
  reset_token_expires TIMESTAMPTZ,
  last_login_at TIMESTAMPTZ,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS users_inst_role_idx ON users(institution_id, role_id);

CREATE TABLE IF NOT EXISTS escalation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  days_before_due_notify_owner INTEGER NOT NULL DEFAULT 3,
  notify_on_due_date BOOLEAN NOT NULL DEFAULT TRUE,
  days_overdue_notify_manager INTEGER NOT NULL DEFAULT 2,
  days_overdue_notify_director INTEGER NOT NULL DEFAULT 5,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sop_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  policy_code VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  category VARCHAR(120) NOT NULL DEFAULT 'Operations',
  purpose TEXT NOT NULL DEFAULT '',
  scope TEXT NOT NULL DEFAULT '',
  trigger_event TEXT NOT NULL DEFAULT '',
  required_inputs TEXT NOT NULL DEFAULT '',
  responsible_role_id UUID REFERENCES roles(id) ON DELETE SET NULL,
  approval_authority_role_id UUID REFERENCES roles(id) ON DELETE SET NULL,
  expected_output TEXT NOT NULL DEFAULT '',
  target_days INTEGER NOT NULL DEFAULT 14,
  escalation_process TEXT NOT NULL DEFAULT '',
  steps_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  version VARCHAR(32) NOT NULL DEFAULT '1.0',
  effective_date TIMESTAMPTZ,
  review_date TIMESTAMPTZ,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  created_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(institution_id, policy_code, version)
);

CREATE TABLE IF NOT EXISTS responsibilities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  code VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  functional_category VARCHAR(120) NOT NULL,
  module_key VARCHAR(64) NOT NULL,
  responsible_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  accountable_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  supporting_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  sop_id UUID REFERENCES sop_templates(id) ON DELETE SET NULL,
  required_inputs TEXT NOT NULL DEFAULT '',
  workflow_stages JSONB NOT NULL DEFAULT '[]'::jsonb,
  expected_deliverables TEXT NOT NULL DEFAULT '',
  performance_indicators TEXT NOT NULL DEFAULT '',
  target_completion_days INTEGER NOT NULL DEFAULT 14,
  approval_required BOOLEAN NOT NULL DEFAULT TRUE,
  approval_authority_id UUID REFERENCES users(id) ON DELETE SET NULL,
  escalation_rule_id UUID REFERENCES escalation_rules(id) ON DELETE SET NULL,
  reporting_frequency VARCHAR(64) NOT NULL DEFAULT 'Monthly',
  completion_evidence TEXT NOT NULL DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(institution_id, code)
);

CREATE TABLE IF NOT EXISTS workflow_instances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  sop_template_id UUID NOT NULL REFERENCES sop_templates(id) ON DELETE RESTRICT,
  responsibility_id UUID REFERENCES responsibilities(id) ON DELETE SET NULL,
  title VARCHAR(255) NOT NULL,
  initiative_category VARCHAR(120),
  current_stage_index INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  initiated_by_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS kpis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  code VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  responsible_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  responsibility_id UUID REFERENCES responsibilities(id) ON DELETE SET NULL,
  measurement_definition TEXT NOT NULL,
  calculation_mode VARCHAR(32) NOT NULL DEFAULT 'manual_verified',
  auto_source_category VARCHAR(120),
  annual_target NUMERIC(12,2) NOT NULL DEFAULT 0,
  quarterly_target NUMERIC(12,2) NOT NULL DEFAULT 0,
  actual_achievement NUMERIC(12,2) NOT NULL DEFAULT 0,
  unit VARCHAR(32) NOT NULL DEFAULT 'count',
  evidence_source TEXT NOT NULL DEFAULT '',
  weight_percent NUMERIC(5,2) NOT NULL DEFAULT 10,
  reporting_frequency VARCHAR(64) NOT NULL DEFAULT 'Quarterly',
  reviewing_authority_id UUID REFERENCES users(id) ON DELETE SET NULL,
  approval_status VARCHAR(32) NOT NULL DEFAULT 'pending_approval',
  fiscal_year VARCHAR(16) NOT NULL DEFAULT '2026-27',
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(institution_id, code, fiscal_year)
);

CREATE TABLE IF NOT EXISTS kpi_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kpi_id UUID NOT NULL REFERENCES kpis(id) ON DELETE CASCADE,
  source_entity_key VARCHAR(160) NOT NULL,
  delta_value NUMERIC(12,2) NOT NULL DEFAULT 1,
  notes TEXT NOT NULL DEFAULT '',
  evidence_document_id UUID,
  verified_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE(kpi_id, source_entity_key)
);

CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  task_code VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  responsibility_id UUID REFERENCES responsibilities(id) ON DELETE SET NULL,
  workflow_instance_id UUID REFERENCES workflow_instances(id) ON DELETE SET NULL,
  parent_project_type VARCHAR(64),
  parent_project_name VARCHAR(200),
  assigned_to_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  accountable_manager_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  supporting_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  category VARCHAR(120) NOT NULL DEFAULT 'General',
  priority VARCHAR(32) NOT NULL DEFAULT 'medium',
  status VARCHAR(40) NOT NULL DEFAULT 'assigned',
  start_date TIMESTAMPTZ,
  due_date TIMESTAMPTZ NOT NULL,
  estimated_hours NUMERIC(6,1) DEFAULT 4,
  dependencies JSONB NOT NULL DEFAULT '[]'::jsonb,
  required_inputs TEXT NOT NULL DEFAULT '',
  checklist_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  expected_deliverable TEXT NOT NULL DEFAULT '',
  completion_criteria TEXT NOT NULL DEFAULT '',
  progress_percent INTEGER NOT NULL DEFAULT 0,
  approval_required BOOLEAN NOT NULL DEFAULT TRUE,
  approval_authority_id UUID REFERENCES users(id) ON DELETE SET NULL,
  completion_evidence TEXT NOT NULL DEFAULT '',
  actual_completed_at TIMESTAMPTZ,
  delay_reason TEXT,
  escalation_level INTEGER NOT NULL DEFAULT 0,
  kpi_id UUID REFERENCES kpis(id) ON DELETE SET NULL,
  recurrence_rule VARCHAR(64),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(institution_id, task_code)
);
CREATE INDEX IF NOT EXISTS tasks_assignee_status_idx ON tasks(assigned_to_id, status);

CREATE TABLE IF NOT EXISTS task_subtasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  is_done BOOLEAN NOT NULL DEFAULT FALSE,
  assigned_to_id UUID REFERENCES users(id) ON DELETE SET NULL,
  due_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS task_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS task_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  decision VARCHAR(32) NOT NULL,
  remarks TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  doc_code VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category VARCHAR(120) NOT NULL DEFAULT 'Evidence',
  classification VARCHAR(32) NOT NULL DEFAULT 'internal',
  allowed_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  retention_days INTEGER NOT NULL DEFAULT 1825,
  current_version INTEGER NOT NULL DEFAULT 1,
  uploaded_by_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  linked_entity_type VARCHAR(64),
  linked_entity_id UUID,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(institution_id, doc_code)
);

CREATE TABLE IF NOT EXISTS document_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(128) NOT NULL,
  size_bytes INTEGER NOT NULL,
  storage_path TEXT NOT NULL,
  sha256 VARCHAR(64) NOT NULL,
  uploaded_by_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  change_notes TEXT NOT NULL DEFAULT 'Initial upload',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(64) NOT NULL,
  severity VARCHAR(32) NOT NULL DEFAULT 'info',
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  link_url VARCHAR(255),
  entity_type VARCHAR(64),
  entity_id UUID,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  email_dispatched BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS notif_user_read_idx ON notifications(user_id, is_read);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID REFERENCES institutions(id) ON DELETE SET NULL,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_email VARCHAR(255),
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(64),
  summary TEXT NOT NULL,
  changes_json JSONB,
  ip_address VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS audit_entity_idx ON audit_logs(entity_type, entity_id);
`;

export async function runMigrations(): Promise<void> {
  await execRawSql(PHASE1_MIGRATION_SQL);
}
