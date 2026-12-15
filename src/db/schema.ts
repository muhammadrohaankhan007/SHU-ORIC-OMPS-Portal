import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  numeric,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const TASK_STATUSES = [
  "draft",
  "assigned",
  "accepted",
  "in_progress",
  "awaiting_information",
  "awaiting_external_response",
  "blocked",
  "submitted_for_review",
  "revision_required",
  "approved",
  "completed",
  "overdue",
  "cancelled",
] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["low", "medium", "high", "critical"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const DOC_CLASSIFICATIONS = [
  "public",
  "internal",
  "confidential",
  "restricted",
] as const;
export type DocClassification = (typeof DOC_CLASSIFICATIONS)[number];

export const PERMISSION_SCOPES = ["all", "department", "own", "shared"] as const;
export type PermissionScope = (typeof PERMISSION_SCOPES)[number];

// 1. Institutions (Multi-university scalable from day 1)
export const institutions = pgTable("institutions", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  name: varchar("name", { length: 255 }).notNull(),
  shortName: varchar("short_name", { length: 64 }).notNull(),
  city: varchar("city", { length: 120 }).notNull().default("Karachi"),
  country: varchar("country", { length: 120 }).notNull().default("Pakistan"),
  timezone: varchar("timezone", { length: 64 }).notNull().default("Asia/Karachi"),
  currency: varchar("currency", { length: 16 }).notNull().default("PKR"),
  primaryColor: varchar("primary_color", { length: 32 }).notNull().default("#0F2744"),
  accentColor: varchar("accent_color", { length: 32 }).notNull().default("#0D9488"),
  logoUrl: text("logo_url"),
  settingsJson: jsonb("settings_json").$type<Record<string, unknown>>().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// 2. Departments
export const departments = pgTable(
  "departments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    facultyName: varchar("faculty_name", { length: 200 }).notNull(),
    departmentName: varchar("department_name", { length: 200 }).notNull(),
    code: varchar("code", { length: 32 }).notNull(),
    headUserId: uuid("head_user_id"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("departments_inst_code_idx").on(table.institutionId, table.code)]
);

// 3. Roles (Configurable RBAC)
export const roles = pgTable(
  "roles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    slug: varchar("slug", { length: 64 }).notNull(),
    name: varchar("name", { length: 128 }).notNull(),
    description: text("description").notNull().default(""),
    isExternal: boolean("is_external").notNull().default(false),
    isSystem: boolean("is_system").notNull().default(false),
    hierarchyLevel: integer("hierarchy_level").notNull().default(50),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("roles_inst_slug_idx").on(table.institutionId, table.slug)]
);

// 4. Permissions
export const permissions = pgTable(
  "permissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    module: varchar("module", { length: 64 }).notNull(),
    action: varchar("action", { length: 64 }).notNull(),
    description: text("description").notNull().default(""),
  },
  (table) => [uniqueIndex("permissions_mod_act_idx").on(table.module, table.action)]
);

// 5. Role-Permission Assignments
export const rolePermissions = pgTable(
  "role_permissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionId: uuid("permission_id")
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
    scope: varchar("scope", { length: 32 }).$type<PermissionScope>().notNull().default("own"),
  },
  (table) => [uniqueIndex("role_perms_unique_idx").on(table.roleId, table.permissionId)]
);

// 6. Users
export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    departmentId: uuid("department_id").references(() => departments.id, {
      onDelete: "set null",
    }),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "restrict" }),
    reportsToId: uuid("reports_to_id"),
    employeeId: varchar("employee_id", { length: 64 }),
    fullName: varchar("full_name", { length: 200 }).notNull(),
    email: varchar("email", { length: 255 }).notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    designation: varchar("designation", { length: 200 }).notNull().default(""),
    phone: varchar("phone", { length: 64 }),
    isActive: boolean("is_active").notNull().default(true),
    mfaEnabled: boolean("mfa_enabled").notNull().default(false),
    resetTokenHash: text("reset_token_hash"),
    resetTokenExpires: timestamp("reset_token_expires", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("users_inst_role_idx").on(table.institutionId, table.roleId)]
);

// 7. Escalation Rules
export const escalationRules = pgTable("escalation_rules", {
  id: uuid("id").defaultRandom().primaryKey(),
  institutionId: uuid("institution_id")
    .notNull()
    .references(() => institutions.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 160 }).notNull(),
  description: text("description").notNull().default(""),
  daysBeforeDueNotifyOwner: integer("days_before_due_notify_owner").notNull().default(3),
  notifyOnDueDate: boolean("notify_on_due_date").notNull().default(true),
  daysOverdueNotifyManager: integer("days_overdue_notify_manager").notNull().default(2),
  daysOverdueNotifyDirector: integer("days_overdue_notify_director").notNull().default(5),
  isDefault: boolean("is_default").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// 8. SOP & Policy Templates (Workflow Blueprints)
export interface SopStageDefinition {
  stageOrder: number;
  name: string;
  description: string;
  defaultRoleSlug: string;
  dueDaysOffset: number;
  expectedDeliverable: string;
  approvalRequired: boolean;
  checklist: string[];
}

export const sopTemplates = pgTable(
  "sop_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    policyCode: varchar("policy_code", { length: 64 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    category: varchar("category", { length: 120 }).notNull().default("Operations"),
    purpose: text("purpose").notNull().default(""),
    scope: text("scope").notNull().default(""),
    triggerEvent: text("trigger_event").notNull().default(""),
    requiredInputs: text("required_inputs").notNull().default(""),
    responsibleRoleId: uuid("responsible_role_id").references(() => roles.id, {
      onDelete: "set null",
    }),
    approvalAuthorityRoleId: uuid("approval_authority_role_id").references(() => roles.id, {
      onDelete: "set null",
    }),
    expectedOutput: text("expected_output").notNull().default(""),
    targetDays: integer("target_days").notNull().default(14),
    escalationProcess: text("escalation_process").notNull().default(""),
    stepsJson: jsonb("steps_json").$type<SopStageDefinition[]>().notNull().default([]),
    version: varchar("version", { length: 32 }).notNull().default("1.0"),
    effectiveDate: timestamp("effective_date", { withTimezone: true }),
    reviewDate: timestamp("review_date", { withTimezone: true }),
    status: varchar("status", { length: 32 }).notNull().default("active"),
    createdById: uuid("created_by_id").references(() => users.id, { onDelete: "set null" }),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("sop_inst_code_ver_idx").on(table.institutionId, table.policyCode, table.version)]
);

// 9. Universal Responsibility Register (Section 4)
export const responsibilities = pgTable(
  "responsibilities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 64 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    functionalCategory: varchar("functional_category", { length: 120 }).notNull(),
    moduleKey: varchar("module_key", { length: 64 }).notNull(),
    responsibleUserId: uuid("responsible_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    accountableUserId: uuid("accountable_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    supportingUserIds: jsonb("supporting_user_ids").$type<string[]>().notNull().default([]),
    sopId: uuid("sop_id").references(() => sopTemplates.id, { onDelete: "set null" }),
    requiredInputs: text("required_inputs").notNull().default(""),
    workflowStages: jsonb("workflow_stages").$type<string[]>().notNull().default([]),
    expectedDeliverables: text("expected_deliverables").notNull().default(""),
    performanceIndicators: text("performance_indicators").notNull().default(""),
    targetCompletionDays: integer("target_completion_days").notNull().default(14),
    approvalRequired: boolean("approval_required").notNull().default(true),
    approvalAuthorityId: uuid("approval_authority_id").references(() => users.id, {
      onDelete: "set null",
    }),
    escalationRuleId: uuid("escalation_rule_id").references(() => escalationRules.id, {
      onDelete: "set null",
    }),
    reportingFrequency: varchar("reporting_frequency", { length: 64 })
      .notNull()
      .default("Monthly"),
    completionEvidence: text("completion_evidence").notNull().default(""),
    status: varchar("status", { length: 32 }).notNull().default("active"),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("resp_inst_code_idx").on(table.institutionId, table.code)]
);

// 10. Workflow Instances (SOP Executions)
export const workflowInstances = pgTable("workflow_instances", {
  id: uuid("id").defaultRandom().primaryKey(),
  institutionId: uuid("institution_id")
    .notNull()
    .references(() => institutions.id, { onDelete: "cascade" }),
  sopTemplateId: uuid("sop_template_id")
    .notNull()
    .references(() => sopTemplates.id, { onDelete: "restrict" }),
  responsibilityId: uuid("responsibility_id").references(() => responsibilities.id, {
    onDelete: "set null",
  }),
  title: varchar("title", { length: 255 }).notNull(),
  initiativeCategory: varchar("initiative_category", { length: 120 }),
  currentStageIndex: integer("current_stage_index").notNull().default(0),
  status: varchar("status", { length: 32 }).notNull().default("active"),
  initiatedById: uuid("initiated_by_id")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  isDemo: boolean("is_demo").notNull().default(false),
});

// 11. KPIs & Employee Performance (Section 28)
export const kpis = pgTable(
  "kpis",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 64 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    responsibleUserId: uuid("responsible_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    responsibilityId: uuid("responsibility_id").references(() => responsibilities.id, {
      onDelete: "set null",
    }),
    measurementDefinition: text("measurement_definition").notNull(),
    calculationMode: varchar("calculation_mode", { length: 32 })
      .notNull()
      .default("manual_verified"), // manual_verified | auto_tasks
    autoSourceCategory: varchar("auto_source_category", { length: 120 }),
    annualTarget: numeric("annual_target", { precision: 12, scale: 2 }).notNull().default("0"),
    quarterlyTarget: numeric("quarterly_target", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    actualAchievement: numeric("actual_achievement", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    unit: varchar("unit", { length: 32 }).notNull().default("count"),
    evidenceSource: text("evidence_source").notNull().default(""),
    weightPercent: numeric("weight_percent", { precision: 5, scale: 2 }).notNull().default("10"),
    reportingFrequency: varchar("reporting_frequency", { length: 64 })
      .notNull()
      .default("Quarterly"),
    reviewingAuthorityId: uuid("reviewing_authority_id").references(() => users.id, {
      onDelete: "set null",
    }),
    approvalStatus: varchar("approval_status", { length: 32 })
      .notNull()
      .default("pending_approval"), // draft | pending_approval | approved | revision_required
    fiscalYear: varchar("fiscal_year", { length: 16 }).notNull().default("2026-27"),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("kpis_inst_code_fy_idx").on(table.institutionId, table.code, table.fiscalYear)]
);

// KPI Verified Records (prevents duplicate counting via unique sourceEntityKey)
export const kpiRecords = pgTable(
  "kpi_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    kpiId: uuid("kpi_id")
      .notNull()
      .references(() => kpis.id, { onDelete: "cascade" }),
    sourceEntityKey: varchar("source_entity_key", { length: 160 }).notNull(),
    deltaValue: numeric("delta_value", { precision: 12, scale: 2 }).notNull().default("1"),
    notes: text("notes").notNull().default(""),
    evidenceDocumentId: uuid("evidence_document_id"),
    verifiedById: uuid("verified_by_id").references(() => users.id, { onDelete: "set null" }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }).defaultNow().notNull(),
    isDemo: boolean("is_demo").notNull().default(false),
  },
  (table) => [uniqueIndex("kpi_records_dedupe_idx").on(table.kpiId, table.sourceEntityKey)]
);

// 12. Universal Task Management Engine (Section 5)
export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    taskCode: varchar("task_code", { length: 64 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").notNull().default(""),
    responsibilityId: uuid("responsibility_id").references(() => responsibilities.id, {
      onDelete: "set null",
    }),
    workflowInstanceId: uuid("workflow_instance_id").references(() => workflowInstances.id, {
      onDelete: "set null",
    }),
    parentProjectType: varchar("parent_project_type", { length: 64 }),
    parentProjectName: varchar("parent_project_name", { length: 200 }),
    assignedToId: uuid("assigned_to_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    accountableManagerId: uuid("accountable_manager_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    supportingUserIds: jsonb("supporting_user_ids").$type<string[]>().notNull().default([]),
    category: varchar("category", { length: 120 }).notNull().default("General"),
    priority: varchar("priority", { length: 32 }).$type<TaskPriority>().notNull().default("medium"),
    status: varchar("status", { length: 40 }).$type<TaskStatus>().notNull().default("assigned"),
    startDate: timestamp("start_date", { withTimezone: true }),
    dueDate: timestamp("due_date", { withTimezone: true }).notNull(),
    estimatedHours: numeric("estimated_hours", { precision: 6, scale: 1 }).default("4"),
    dependencies: jsonb("dependencies").$type<string[]>().notNull().default([]),
    requiredInputs: text("required_inputs").notNull().default(""),
    checklistJson: jsonb("checklist_json").$type<ChecklistItem[]>().notNull().default([]),
    expectedDeliverable: text("expected_deliverable").notNull().default(""),
    completionCriteria: text("completion_criteria").notNull().default(""),
    progressPercent: integer("progress_percent").notNull().default(0),
    approvalRequired: boolean("approval_required").notNull().default(true),
    approvalAuthorityId: uuid("approval_authority_id").references(() => users.id, {
      onDelete: "set null",
    }),
    completionEvidence: text("completion_evidence").notNull().default(""),
    actualCompletedAt: timestamp("actual_completed_at", { withTimezone: true }),
    delayReason: text("delay_reason"),
    escalationLevel: integer("escalation_level").notNull().default(0), // 0=none, 1=reminder, 2=manager, 3=director
    kpiId: uuid("kpi_id").references(() => kpis.id, { onDelete: "set null" }),
    recurrenceRule: varchar("recurrence_rule", { length: 64 }), // null | weekly | monthly | quarterly
    isDemo: boolean("is_demo").notNull().default(false),
    createdById: uuid("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("tasks_inst_code_idx").on(table.institutionId, table.taskCode),
    index("tasks_assignee_status_idx").on(table.assignedToId, table.status),
  ]
);

export const taskSubtasks = pgTable("task_subtasks", {
  id: uuid("id").defaultRandom().primaryKey(),
  taskId: uuid("task_id")
    .notNull()
    .references(() => tasks.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 255 }).notNull(),
  isDone: boolean("is_done").notNull().default(false),
  assignedToId: uuid("assigned_to_id").references(() => users.id, { onDelete: "set null" }),
  dueDate: timestamp("due_date", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const taskComments = pgTable("task_comments", {
  id: uuid("id").defaultRandom().primaryKey(),
  taskId: uuid("task_id")
    .notNull()
    .references(() => tasks.id, { onDelete: "cascade" }),
  authorId: uuid("author_id")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const taskApprovals = pgTable("task_approvals", {
  id: uuid("id").defaultRandom().primaryKey(),
  taskId: uuid("task_id")
    .notNull()
    .references(() => tasks.id, { onDelete: "cascade" }),
  reviewerId: uuid("reviewer_id")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  decision: varchar("decision", { length: 32 }).notNull(), // approved | revision_required | rejected
  remarks: text("remarks").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// 13. Secure Document Management (Versioned + Classification)
export const documents = pgTable(
  "documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    docCode: varchar("doc_code", { length: 64 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").notNull().default(""),
    category: varchar("category", { length: 120 }).notNull().default("Evidence"),
    classification: varchar("classification", { length: 32 })
      .$type<DocClassification>()
      .notNull()
      .default("internal"),
    allowedUserIds: jsonb("allowed_user_ids").$type<string[]>().notNull().default([]),
    retentionDays: integer("retention_days").notNull().default(1825), // 5 years default
    currentVersion: integer("current_version").notNull().default(1),
    uploadedById: uuid("uploaded_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    linkedEntityType: varchar("linked_entity_type", { length: 64 }),
    linkedEntityId: uuid("linked_entity_id"),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("docs_inst_code_idx").on(table.institutionId, table.docCode)]
);

export const documentVersions = pgTable("document_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  documentId: uuid("document_id")
    .notNull()
    .references(() => documents.id, { onDelete: "cascade" }),
  versionNumber: integer("version_number").notNull(),
  fileName: varchar("file_name", { length: 255 }).notNull(),
  mimeType: varchar("mime_type", { length: 128 }).notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  storagePath: text("storage_path").notNull(),
  sha256: varchar("sha256", { length: 64 }).notNull(),
  uploadedById: uuid("uploaded_by_id")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  changeNotes: text("change_notes").notNull().default("Initial upload"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// 14. Notifications
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 64 }).notNull(), // task_assigned | deadline_approaching | overdue_escalation | approval_pending | kpi_shortfall | system
    severity: varchar("severity", { length: 32 }).notNull().default("info"), // info | warning | critical
    title: varchar("title", { length: 255 }).notNull(),
    message: text("message").notNull(),
    linkUrl: varchar("link_url", { length: 255 }),
    entityType: varchar("entity_type", { length: 64 }),
    entityId: uuid("entity_id"),
    isRead: boolean("is_read").notNull().default(false),
    emailDispatched: boolean("email_dispatched").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("notif_user_read_idx").on(table.userId, table.isRead)]
);

// 15. Immutable Audit Logs
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    institutionId: uuid("institution_id").references(() => institutions.id, {
      onDelete: "set null",
    }),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    actorEmail: varchar("actor_email", { length: 255 }),
    action: varchar("action", { length: 80 }).notNull(),
    entityType: varchar("entity_type", { length: 64 }).notNull(),
    entityId: varchar("entity_id", { length: 64 }),
    summary: text("summary").notNull(),
    changesJson: jsonb("changes_json").$type<Record<string, unknown>>(),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("audit_entity_idx").on(table.entityType, table.entityId)]
);
