import bcrypt from "bcryptjs";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { eq } from "drizzle-orm";
import {
  db,
  institutions,
  departments,
  roles,
  permissions,
  rolePermissions,
  users,
  escalationRules,
  sopTemplates,
  responsibilities,
  workflowInstances,
  kpis,
  tasks,
  taskSubtasks,
  documents,
  documentVersions,
  notifications,
  auditLogs,
  type PermissionScope,
  type SopStageDefinition,
} from "./index";
import { runMigrations } from "./migrate";

const MODULES = [
  "dashboard",
  "responsibilities",
  "tasks",
  "sops",
  "documents",
  "kpis",
  "notifications",
  "users",
  "settings",
  "reports",
  "audit",
] as const;

const ACTIONS = [
  "view",
  "create",
  "edit",
  "delete",
  "approve",
  "export",
  "configure",
  "view_confidential",
] as const;

export async function seedDatabase(): Promise<void> {
  await runMigrations();

  const existingInst = await db
    .select()
    .from(institutions)
    .where(eq(institutions.code, "SHU"))
    .limit(1);

  if (existingInst.length > 0) {
    return; // Already seeded
  }

  // 1. Institution: Salim Habib University
  const [shu] = await db
    .insert(institutions)
    .values({
      code: "SHU",
      name: "Salim Habib University",
      shortName: "SHU ORIC",
      city: "Karachi",
      country: "Pakistan",
      timezone: "Asia/Karachi",
      currency: "PKR",
      primaryColor: "#0F2744",
      accentColor: "#0D9488",
      settingsJson: {
        fiscalYear: "2026-27",
        demoBannerVisible: true,
        requireApprovalForTaskCompletion: true,
        mfaOptional: true,
      },
    })
    .returning();

  // 2. Departments
  const deptRows = await db
    .insert(departments)
    .values([
      {
        institutionId: shu.id,
        facultyName: "Office of Research, Innovation & Commercialization",
        departmentName: "ORIC Central Office",
        code: "ORIC",
      },
      {
        institutionId: shu.id,
        facultyName: "Faculty of Pharmacy",
        departmentName: "Pharmaceutics & Pharmaceutical Sciences",
        code: "PHARM",
      },
      {
        institutionId: shu.id,
        facultyName: "Faculty of Biosciences",
        departmentName: "Biomedical & Clinical Sciences",
        code: "BIOSCI",
      },
      {
        institutionId: shu.id,
        facultyName: "Faculty of Engineering",
        departmentName: "Biomedical Engineering",
        code: "BME",
      },
      {
        institutionId: shu.id,
        facultyName: "Faculty of Information Technology",
        departmentName: "Computer Science",
        code: "CS",
      },
      {
        institutionId: shu.id,
        facultyName: "Faculty of Management Sciences",
        departmentName: "Business Administration & Entrepreneurship",
        code: "FMS",
      },
    ])
    .returning();

  const deptByCode = Object.fromEntries(deptRows.map((d) => [d.code, d]));

  // 3. Permissions
  const permInserts: { module: string; action: string; description: string }[] = [];
  for (const mod of MODULES) {
    for (const act of ACTIONS) {
      permInserts.push({
        module: mod,
        action: act,
        description: `Allow ${act.replace("_", " ")} on ${mod}`,
      });
    }
  }
  const permRows = await db.insert(permissions).values(permInserts).returning();
  const permKey = (mod: string, act: string) =>
    permRows.find((p) => p.module === mod && p.action === act)!.id;

  // 4. All 14 Configurable Roles
  const roleDefs = [
    {
      slug: "director_oric",
      name: "Director ORIC",
      description:
        "Full ORIC portfolio visibility, strategic leadership, approvals, institutional KPIs, and reporting to Vice Chancellor.",
      isExternal: false,
      isSystem: true,
      hierarchyLevel: 10,
    },
    {
      slug: "manager_bic",
      name: "Manager BIC",
      description:
        "Business incubation, entrepreneurship, academic project screening, ERL assessments, industry projects, prototypes, pilots, and commercialization.",
      isExternal: false,
      isSystem: true,
      hierarchyLevel: 20,
    },
    {
      slug: "manager_research_admin",
      name: "Manager Research & Administration",
      description:
        "Research & grant management, faculty coordination, ORIC administration, HEC compliance, MoU & IP administration, SOPs, and Research Officer supervision.",
      isExternal: false,
      isSystem: true,
      hierarchyLevel: 20,
    },
    {
      slug: "research_officer",
      name: "Research Officer",
      description:
        "Research intelligence, funding opportunity identification, faculty DB management, literature/patent searches, SDG mapping, and meeting documentation.",
      isExternal: false,
      isSystem: true,
      hierarchyLevel: 30,
    },
    {
      slug: "vice_chancellor",
      name: "Vice Chancellor",
      description: "Executive institutional oversight and strategic approvals.",
      isExternal: false,
      isSystem: false,
      hierarchyLevel: 5,
    },
    {
      slug: "dean",
      name: "Dean",
      description: "Faculty-level research, academic projects, and departmental performance view.",
      isExternal: false,
      isSystem: false,
      hierarchyLevel: 25,
    },
    {
      slug: "hod",
      name: "Head of Department",
      description: "Departmental research coordination and FYP oversight.",
      isExternal: false,
      isSystem: false,
      hierarchyLevel: 30,
    },
    {
      slug: "dept_focal_person",
      name: "Departmental ORIC Focal Person",
      description: "Departmental liaison for faculty profiles, grants, and FYP submissions.",
      isExternal: false,
      isSystem: false,
      hierarchyLevel: 35,
    },
    {
      slug: "faculty_member",
      name: "Faculty Member",
      description: "Faculty research profile, grant proposals, supervision, and IP disclosures.",
      isExternal: false,
      isSystem: false,
      hierarchyLevel: 40,
    },
    {
      slug: "student_team",
      name: "Student Project Team",
      description: "Academic/FYP project deliverables, tasks, and incubation applications.",
      isExternal: false,
      isSystem: false,
      hierarchyLevel: 50,
    },
    {
      slug: "industry_partner",
      name: "Industry Partner",
      description: "External partner access strictly limited to explicitly shared projects, MoUs, and documents.",
      isExternal: true,
      isSystem: false,
      hierarchyLevel: 80,
    },
    {
      slug: "mentor",
      name: "Mentor",
      description: "External startup mentor with access only to assigned startups and shared documents.",
      isExternal: true,
      isSystem: false,
      hierarchyLevel: 80,
    },
    {
      slug: "investor",
      name: "Investor",
      description: "External investor with access only to explicitly shared startup profiles and pitch materials.",
      isExternal: true,
      isSystem: false,
      hierarchyLevel: 80,
    },
    {
      slug: "system_admin",
      name: "System Administrator",
      description: "Full technical configuration, security, backups, and user/role administration.",
      isExternal: false,
      isSystem: true,
      hierarchyLevel: 1,
    },
  ];

  const roleRows = await db
    .insert(roles)
    .values(roleDefs.map((r) => ({ ...r, institutionId: shu.id })))
    .returning();
  const roleBySlug = Object.fromEntries(roleRows.map((r) => [r.slug, r]));

  // Helper to assign permissions cleanly
  const rpInserts: { roleId: string; permissionId: string; scope: PermissionScope }[] = [];
  const grant = (slug: string, mod: string, acts: string[], scope: PermissionScope) => {
    const roleId = roleBySlug[slug].id;
    for (const act of acts) {
      rpInserts.push({ roleId, permissionId: permKey(mod, act), scope });
    }
  };

  // System Admin & Director ORIC: full institutional control
  for (const slug of ["system_admin", "director_oric"]) {
    for (const mod of MODULES) {
      grant(slug, mod, [...ACTIONS], "all");
    }
  }

  // Manager BIC
  grant("manager_bic", "dashboard", ["view"], "department");
  grant("manager_bic", "responsibilities", ["view", "create", "edit"], "department");
  grant("manager_bic", "tasks", ["view", "create", "edit", "approve", "export"], "department");
  grant("manager_bic", "sops", ["view", "create", "edit"], "department");
  grant("manager_bic", "documents", ["view", "create", "edit", "view_confidential"], "department");
  grant("manager_bic", "kpis", ["view", "create", "edit", "export"], "department");
  grant("manager_bic", "notifications", ["view", "edit"], "own");
  grant("manager_bic", "reports", ["view", "export"], "department");
  grant("manager_bic", "users", ["view"], "all");

  // Manager Research & Administration
  grant("manager_research_admin", "dashboard", ["view"], "department");
  grant("manager_research_admin", "responsibilities", ["view", "create", "edit", "approve"], "all");
  grant("manager_research_admin", "tasks", ["view", "create", "edit", "approve", "export"], "department");
  grant("manager_research_admin", "sops", ["view", "create", "edit", "approve"], "all");
  grant("manager_research_admin", "documents", ["view", "create", "edit", "view_confidential", "export"], "all");
  grant("manager_research_admin", "kpis", ["view", "create", "edit", "approve", "export"], "department");
  grant("manager_research_admin", "notifications", ["view", "edit"], "own");
  grant("manager_research_admin", "reports", ["view", "export"], "all");
  grant("manager_research_admin", "users", ["view", "create", "edit"], "department");
  grant("manager_research_admin", "audit", ["view"], "department");

  // Research Officer (no confidential access by default, no system settings, no approvals)
  grant("research_officer", "dashboard", ["view"], "own");
  grant("research_officer", "responsibilities", ["view"], "own");
  grant("research_officer", "tasks", ["view", "create", "edit"], "own");
  grant("research_officer", "sops", ["view"], "all");
  grant("research_officer", "documents", ["view", "create"], "own");
  grant("research_officer", "kpis", ["view", "edit"], "own");
  grant("research_officer", "notifications", ["view", "edit"], "own");
  grant("research_officer", "reports", ["view"], "own");
  grant("research_officer", "users", ["view"], "all");

  // Vice Chancellor
  for (const mod of ["dashboard", "responsibilities", "tasks", "sops", "kpis", "reports", "audit"]) {
    grant("vice_chancellor", mod, ["view", "approve", "export"], "all");
  }
  grant("vice_chancellor", "documents", ["view", "view_confidential"], "shared");
  grant("vice_chancellor", "notifications", ["view", "edit"], "own");

  // Dean / HOD / Focal Person / Faculty / Student
  for (const slug of ["dean", "hod", "dept_focal_person"]) {
    grant(slug, "dashboard", ["view"], "department");
    grant(slug, "responsibilities", ["view"], "department");
    grant(slug, "tasks", ["view", "create", "edit"], "department");
    grant(slug, "documents", ["view", "create"], "department");
    grant(slug, "kpis", ["view"], "department");
    grant(slug, "notifications", ["view", "edit"], "own");
  }
  for (const slug of ["faculty_member", "student_team"]) {
    grant(slug, "dashboard", ["view"], "own");
    grant(slug, "tasks", ["view", "edit"], "own");
    grant(slug, "documents", ["view", "create"], "own");
    grant(slug, "notifications", ["view", "edit"], "own");
  }

  // External Roles: strictly shared-only
  for (const slug of ["industry_partner", "mentor", "investor"]) {
    grant(slug, "dashboard", ["view"], "shared");
    grant(slug, "tasks", ["view"], "shared");
    grant(slug, "documents", ["view"], "shared");
    grant(slug, "notifications", ["view", "edit"], "own");
  }

  await db.insert(rolePermissions).values(rpInserts);

  // 5. Default Escalation Rule (Section 30)
  const [defaultEscalation] = await db
    .insert(escalationRules)
    .values({
      institutionId: shu.id,
      name: "SHU ORIC Standard Escalation Policy",
      description:
        "Notify owner 3 days before deadline and on deadline; escalate to reporting manager at 2 days overdue and to Director ORIC at 5 days overdue.",
      daysBeforeDueNotifyOwner: 3,
      notifyOnDueDate: true,
      daysOverdueNotifyManager: 2,
      daysOverdueNotifyDirector: 5,
      isDefault: true,
      isActive: true,
    })
    .returning();

  // 6. Named ORIC Staff & Demo Users
  const defaultPasswordHash = await bcrypt.hash("ORIC@2026!", 10);

  const [director] = await db
    .insert(users)
    .values({
      institutionId: shu.id,
      departmentId: deptByCode["ORIC"].id,
      roleId: roleBySlug["director_oric"].id,
      employeeId: "SHU-ORIC-001",
      fullName: "Mr. Azhar Rizvi",
      email: "azhar.rizvi@shu.edu.pk",
      passwordHash: defaultPasswordHash,
      designation: "Director ORIC",
      phone: "+92-21-35122931",
      isDemo: true,
    })
    .returning();

  const [managerBic] = await db
    .insert(users)
    .values({
      institutionId: shu.id,
      departmentId: deptByCode["ORIC"].id,
      roleId: roleBySlug["manager_bic"].id,
      reportsToId: director.id,
      employeeId: "SHU-ORIC-002",
      fullName: "Dr. Rehan Butt",
      email: "rehan.butt@shu.edu.pk",
      passwordHash: defaultPasswordHash,
      designation: "Manager BIC",
      phone: "+92-21-35122932",
      isDemo: true,
    })
    .returning();

  const [managerRa] = await db
    .insert(users)
    .values({
      institutionId: shu.id,
      departmentId: deptByCode["ORIC"].id,
      roleId: roleBySlug["manager_research_admin"].id,
      reportsToId: director.id,
      employeeId: "SHU-ORIC-003",
      fullName: "Ms. Sadaf Rizvi",
      email: "sadaf.rizvi@shu.edu.pk",
      passwordHash: defaultPasswordHash,
      designation: "Manager Research and Administration",
      phone: "+92-21-35122933",
      isDemo: true,
    })
    .returning();

  const [researchOfficer] = await db
    .insert(users)
    .values({
      institutionId: shu.id,
      departmentId: deptByCode["ORIC"].id,
      roleId: roleBySlug["research_officer"].id,
      reportsToId: managerRa.id,
      employeeId: "SHU-ORIC-004",
      fullName: "Huriam Naeem",
      email: "huriam.naeem@shu.edu.pk",
      passwordHash: defaultPasswordHash,
      designation: "Research Officer",
      phone: "+92-21-35122934",
      isDemo: true,
    })
    .returning();

  // Additional sample institutional/external demo users for RBAC testing
  const [industryPartnerUser] = await db
    .insert(users)
    .values({
      institutionId: shu.id,
      roleId: roleBySlug["industry_partner"].id,
      employeeId: "EXT-IND-001",
      fullName: "Demo Industry Liaison (Fictional)",
      email: "partner.demo@example-industry.pk",
      passwordHash: defaultPasswordHash,
      designation: "External Industry Partner [DEMO]",
      isDemo: true,
    })
    .returning();

  await db.insert(users).values({
    institutionId: shu.id,
    departmentId: deptByCode["ORIC"].id,
    roleId: roleBySlug["system_admin"].id,
    employeeId: "SHU-IT-001",
    fullName: "OMPS System Administrator",
    email: "admin@shu.edu.pk",
    passwordHash: defaultPasswordHash,
    designation: "System Administrator",
    isDemo: true,
  });

  // 7. SOP Templates (Executable Workflows)
  const sopDefs: Array<{
    policyCode: string;
    title: string;
    category: string;
    purpose: string;
    scope: string;
    triggerEvent: string;
    requiredInputs: string;
    responsibleRoleId: string;
    approvalAuthorityRoleId: string;
    expectedOutput: string;
    targetDays: number;
    escalationProcess: string;
    stepsJson: SopStageDefinition[];
  }> = [
    {
      policyCode: "SOP-ORIC-001",
      title: "Strategic Partnership & MoU Lifecycle Execution",
      category: "Partnerships & Industry Engagement",
      purpose:
        "Standardize evaluation, drafting, approval, and implementation tracking of institutional and industry collaborations.",
      scope: "All industry, hospital, medical education, and international partnerships.",
      triggerEvent: "Initial partner discussion or leadership directive.",
      requiredInputs: "Partner profile, collaboration scope, faculty/lab capability brief.",
      responsibleRoleId: roleBySlug["manager_research_admin"].id,
      approvalAuthorityRoleId: roleBySlug["director_oric"].id,
      expectedOutput: "Reviewed draft MoU, authorized approval record, and assigned implementation plan.",
      targetDays: 21,
      escalationProcess: "Escalate delays >2 days to Manager R&A and >5 days to Director ORIC.",
      stepsJson: [
        {
          stageOrder: 1,
          name: "Partner Scoping & Capability Brief",
          description: "Compile partner profile, collaboration objectives, and SHU departmental alignment.",
          defaultRoleSlug: "research_officer",
          dueDaysOffset: 4,
          expectedDeliverable: "Partner Capability & Alignment Brief",
          approvalRequired: false,
          checklist: ["Verify partner profile", "Map SHU departments", "Log preliminary objectives"],
        },
        {
          stageOrder: 2,
          name: "Draft MoU & Internal Compliance Review",
          description: "Prepare draft agreement clauses, deliverables, and review dates.",
          defaultRoleSlug: "manager_research_admin",
          dueDaysOffset: 12,
          expectedDeliverable: "Reviewed Draft MoU Package",
          approvalRequired: true,
          checklist: ["Check institutional clauses", "Define measurable outcomes", "Confirm review cadence"],
        },
        {
          stageOrder: 3,
          name: "Director Authorization & Implementation Plan Setup",
          description: "Obtain authorized review and prepare milestone implementation tasks.",
          defaultRoleSlug: "director_oric",
          dueDaysOffset: 21,
          expectedDeliverable: "Approved Implementation Roadmap Template",
          approvalRequired: true,
          checklist: ["Review resource commitments", "Assign institutional focal persons", "Set quarterly review dates"],
        },
      ],
    },
    {
      policyCode: "SOP-BIC-001",
      title: "Academic Project Screening & ERL Assessment",
      category: "Innovation & Incubation",
      purpose: "Screen academic/FYP projects and conduct evidence-backed 9-dimension ERL evaluations.",
      scope: "All undergraduate, postgraduate, and industry-defined academic projects at SHU.",
      triggerEvent: "Semester project roster import or supervisor nomination.",
      requiredInputs: "Project abstract, student team list, supervisor details, problem statement.",
      responsibleRoleId: roleBySlug["manager_bic"].id,
      approvalAuthorityRoleId: roleBySlug["director_oric"].id,
      expectedOutput: "Verified ERL assessment report with gap remediation tasks.",
      targetDays: 14,
      escalationProcess: "Missing metadata auto-assigned; overdue >2 days escalated to Manager BIC.",
      stepsJson: [
        {
          stageOrder: 1,
          name: "Documentation & Metadata Completeness Audit",
          description: "Verify abstracts, team rosters, SDG alignment, and supervisor endorsements.",
          defaultRoleSlug: "research_officer",
          dueDaysOffset: 5,
          expectedDeliverable: "Verified Project Intake Sheet",
          approvalRequired: false,
          checklist: ["Verify abstract completeness", "Confirm student team roster", "Tag preliminary SDG alignment"],
        },
        {
          stageOrder: 2,
          name: "9-Dimension ERL Rubric Assessment",
          description: "Score project across SHU ERL dimensions with documented evidence and gap analysis.",
          defaultRoleSlug: "manager_bic",
          dueDaysOffset: 14,
          expectedDeliverable: "Approved ERL Assessment & Commercialization Recommendation",
          approvalRequired: true,
          checklist: ["Score all 9 ERL dimensions", "Attach supporting evidence", "Define next-stage tasks"],
        },
      ],
    },
    {
      policyCode: "SOP-BIC-002",
      title: "Healthcare Pilot & Industrial Prototype Validation",
      category: "Prototypes & Pilots",
      purpose:
        "Govern proof-of-concept prototypes and hospital/industrial pilots with strict ethics and validation gates.",
      scope: "Biomedical, pharmaceutical, hospital pilot, and industrial product development initiatives.",
      triggerEvent: "Project approved for prototype or pilot testing stage.",
      requiredInputs: "Technical specifications, pilot protocol, ethics checklist, budget estimate.",
      responsibleRoleId: roleBySlug["manager_bic"].id,
      approvalAuthorityRoleId: roleBySlug["director_oric"].id,
      expectedOutput: "Validated pilot readiness dossier with ethics/regulatory sign-off.",
      targetDays: 25,
      escalationProcess: "Unresolved ethics or safety blocks escalate immediately to Director ORIC.",
      stepsJson: [
        {
          stageOrder: 1,
          name: "Technical & Ethics Compliance Checklist",
          description: "Verify ethics committee requirements, patient data protection, and lab calibration.",
          defaultRoleSlug: "manager_bic",
          dueDaysOffset: 10,
          expectedDeliverable: "Ethics & Technical Readiness Checklist",
          approvalRequired: true,
          checklist: ["Verify IRB/ethics requirement", "Confirm no real patient data in demo", "Review equipment readiness"],
        },
        {
          stageOrder: 2,
          name: "Pilot Protocol & Stakeholder Review",
          description: "Finalize pilot testing protocol and industry/hospital validation metrics.",
          defaultRoleSlug: "manager_bic",
          dueDaysOffset: 25,
          expectedDeliverable: "Approved Pilot Testing Protocol",
          approvalRequired: true,
          checklist: ["Define validation criteria", "Document risk mitigation", "Obtain Director ORIC approval"],
        },
      ],
    },
    {
      policyCode: "SOP-RA-001",
      title: "Faculty Funding Identification & Grant Facilitation",
      category: "Research Grants",
      purpose: "Identify, verify, match, and support faculty submissions for national and international grants.",
      scope: "All HEC, PSF, IGNITE, and international research funding calls.",
      triggerEvent: "New funding call identified by Research Officer or announced by sponsor.",
      requiredInputs: "Funding call URL, eligibility rules, deadline, faculty expertise matrix.",
      responsibleRoleId: roleBySlug["manager_research_admin"].id,
      approvalAuthorityRoleId: roleBySlug["director_oric"].id,
      expectedOutput: "Verified funding circular, matched faculty list, and reviewed proposal package.",
      targetDays: 15,
      escalationProcess: "Grant deadline reminders at -14d, -7d, -3d; overdue review escalated to Director ORIC.",
      stepsJson: [
        {
          stageOrder: 1,
          name: "Opportunity Verification & Faculty Matching",
          description: "Validate eligibility, budget ceiling, and shortlist qualified SHU faculty.",
          defaultRoleSlug: "research_officer",
          dueDaysOffset: 3,
          expectedDeliverable: "Verified Funding Brief & Matched Faculty List",
          approvalRequired: false,
          checklist: ["Verify source URL and deadline", "Check institutional eligibility", "Match against faculty expertise DB"],
        },
        {
          stageOrder: 2,
          name: "Proposal Compliance Check & Institutional Endorsement",
          description: "Review draft proposal, budget compliance, and prepare ORIC endorsement.",
          defaultRoleSlug: "manager_research_admin",
          dueDaysOffset: 12,
          expectedDeliverable: "Compliance-Reviewed Grant Package",
          approvalRequired: true,
          checklist: ["Verify required annexures", "Confirm budget format in PKR", "Submit for Director endorsement"],
        },
      ],
    },
    {
      policyCode: "SOP-RA-002",
      title: "Intellectual Property Disclosure & Prior Art Screening",
      category: "Intellectual Property",
      purpose: "Confidentially intake invention disclosures, perform preliminary prior art search, and prepare filing recommendations.",
      scope: "Patents, copyrights, software IP, industrial designs, and trademarks.",
      triggerEvent: "Inventor submits Invention Disclosure Form (IDF).",
      requiredInputs: "Confidential IDF, inventor ownership shares, funding source disclosure.",
      responsibleRoleId: roleBySlug["manager_research_admin"].id,
      approvalAuthorityRoleId: roleBySlug["director_oric"].id,
      expectedOutput: "Prior art screening memo and authorized IP filing recommendation.",
      targetDays: 18,
      escalationProcess: "Confidential records restricted; delays >2 days escalate to Manager R&A and Director ORIC.",
      stepsJson: [
        {
          stageOrder: 1,
          name: "Preliminary Prior Art Search",
          description: "Conduct structured patent/literature screening without exposing confidential claims publicly.",
          defaultRoleSlug: "research_officer",
          dueDaysOffset: 7,
          expectedDeliverable: "Preliminary Prior Art Search Memo",
          approvalRequired: false,
          checklist: ["Search patent databases", "Compile closest prior references", "Flag novelty considerations"],
        },
        {
          stageOrder: 2,
          name: "Ownership & Filing Recommendation Review",
          description: "Review SHU IP policy ownership terms and prepare filing recommendation for Director ORIC.",
          defaultRoleSlug: "manager_research_admin",
          dueDaysOffset: 18,
          expectedDeliverable: "IP Filing Recommendation Dossier",
          approvalRequired: true,
          checklist: ["Verify inventor signatures", "Confirm confidentiality classification", "Route for Director authorization"],
        },
      ],
    },
  ];

  const insertedSops = await db
    .insert(sopTemplates)
    .values(
      sopDefs.map((s) => ({
        ...s,
        institutionId: shu.id,
        effectiveDate: new Date("2026-07-01T00:00:00+05:00"),
        reviewDate: new Date("2027-06-30T00:00:00+05:00"),
        createdById: director.id,
        isDemo: true,
      }))
    )
    .returning();

  const sopByCode = Object.fromEntries(insertedSops.map((s) => [s.policyCode, s]));

  // 8. Universal Responsibility Register (Section 4) covering all 4 ORIC staff & 10 demo categories
  const respDefs = [
    {
      code: "RESP-DIR-001",
      title: "Strategic Planning, Venture Capital & Industry Engagement Leadership",
      description:
        "Lead institutional 3-year strategic roadmap, international/industry partnerships, venture capital engagement, and Vice Chancellor executive reporting.",
      functionalCategory: "Strategic Leadership",
      moduleKey: "strategic_planning",
      responsibleUserId: director.id,
      accountableUserId: director.id,
      supportingUserIds: [managerBic.id, managerRa.id],
      sopId: sopByCode["SOP-ORIC-001"].id,
      requiredInputs: "Departmental research plans, industry leads, quarterly KPI summaries.",
      workflowStages: ["Strategic Scoping", "Stakeholder Alignment", "Approval", "Quarterly Review"],
      expectedDeliverables: "Annual Operational Plan, Quarterly VC Report, Partnership Review Decisions.",
      performanceIndicators: "Strategic partnerships progressed, institutional funding initiatives, revenue initiatives.",
      targetCompletionDays: 30,
      approvalRequired: true,
      approvalAuthorityId: director.id,
      reportingFrequency: "Quarterly",
      completionEvidence: "Signed quarterly strategic review minutes & approved dashboard snapshot.",
    },
    {
      code: "RESP-DIR-002",
      title: "Institutional Commercialization, Revenue & Policy Governance",
      description:
        "Approve ORIC policies, IP filing decisions, resource allocations within delegated authority, and institutional revenue initiatives.",
      functionalCategory: "Governance & Commercialization",
      moduleKey: "commercialization",
      responsibleUserId: director.id,
      accountableUserId: director.id,
      supportingUserIds: [managerBic.id, managerRa.id],
      sopId: sopByCode["SOP-ORIC-001"].id,
      requiredInputs: "Draft policies, commercialization dossiers, financial summaries.",
      workflowStages: ["Policy Review", "Financial Check", "Authorization", "Implementation Audit"],
      expectedDeliverables: "Approved ORIC policies, authorized resource memos, revenue tracking reviews.",
      performanceIndicators: "Policy review compliance, approved commercialization pipelines.",
      targetCompletionDays: 14,
      approvalRequired: true,
      approvalAuthorityId: director.id,
      reportingFrequency: "Monthly",
      completionEvidence: "Approved policy version record in OMPS Document Repository.",
    },
    {
      code: "RESP-BIC-001",
      title: "Academic Project Screening & 9-Dimension ERL Assessments",
      description:
        "Screen class/FYP projects across SHU faculties and execute evidence-backed Entrepreneurship Readiness Level (ERL) evaluations.",
      functionalCategory: "Innovation & ERL",
      moduleKey: "erl_assessments",
      responsibleUserId: managerBic.id,
      accountableUserId: director.id,
      supportingUserIds: [researchOfficer.id],
      sopId: sopByCode["SOP-BIC-001"].id,
      requiredInputs: "Semester FYP rosters, abstracts, supervisor endorsements.",
      workflowStages: ["Intake", "Completeness Check", "ERL Rubric Scoring", "Commercialization Routing"],
      expectedDeliverables: "Screened project register, ERL assessment reports, gap remediation tasks.",
      performanceIndicators: "500 academic projects screened; 100 ERL assessments; 50 promising projects identified.",
      targetCompletionDays: 14,
      approvalRequired: true,
      approvalAuthorityId: director.id,
      reportingFrequency: "Monthly",
      completionEvidence: "Verified ERL scoring records with attached evidence files.",
    },
    {
      code: "RESP-BIC-002",
      title: "Business Incubation, Islamic Entrepreneurship & Startup Mentoring",
      description:
        "Manage startup intake, cohort onboarding, Islamic entrepreneurship tracks, mentor assignments, and investor pitch readiness.",
      functionalCategory: "Business Incubation",
      moduleKey: "incubation",
      responsibleUserId: managerBic.id,
      accountableUserId: director.id,
      supportingUserIds: [researchOfficer.id],
      sopId: sopByCode["SOP-BIC-001"].id,
      requiredInputs: "Startup applications, business model canvas, mentor roster.",
      workflowStages: ["Application", "Screening", "Onboarding", "Mentoring", "Investment Readiness"],
      expectedDeliverables: "Cohort onboarding dossiers, mentoring logs, investment readiness checklists.",
      performanceIndicators: "15 startups inducted; 5 startups achieving initial revenue.",
      targetCompletionDays: 21,
      approvalRequired: true,
      approvalAuthorityId: director.id,
      reportingFrequency: "Monthly",
      completionEvidence: "Approved onboarding checklists and verified milestone logs.",
    },
    {
      code: "RESP-BIC-003",
      title: "Industry Projects, Prototypes & Hospital Pilot Validation",
      description:
        "Coordinate industrial product development, laboratory testing collaborations, and hospital pilot validation with ethics/regulatory compliance.",
      functionalCategory: "Prototypes & Pilots",
      moduleKey: "prototypes_pilots",
      responsibleUserId: managerBic.id,
      accountableUserId: director.id,
      supportingUserIds: [managerRa.id],
      sopId: sopByCode["SOP-BIC-002"].id,
      requiredInputs: "Industry problem statements, technical specs, ethics protocols.",
      workflowStages: ["Problem Assessment", "Prototype Planning", "Ethics & Safety Gate", "Pilot Validation"],
      expectedDeliverables: "Pilot testing protocols, ethics clearance checklist, validation reports.",
      performanceIndicators: "30 industry-defined projects; 20 prototypes advanced; 10 industry pilots.",
      targetCompletionDays: 25,
      approvalRequired: true,
      approvalAuthorityId: director.id,
      reportingFrequency: "Monthly",
      completionEvidence: "Signed ethics & pilot validation dossier.",
    },
    {
      code: "RESP-RA-001",
      title: "Research Funding, Grant Facilitation & Faculty Research DB",
      description:
        "Facilitate faculty grant applications, circulate verified funding calls, and maintain 100% verified faculty research profiles.",
      functionalCategory: "Research & Grants",
      moduleKey: "research_grants",
      responsibleUserId: managerRa.id,
      accountableUserId: director.id,
      supportingUserIds: [researchOfficer.id],
      sopId: sopByCode["SOP-RA-001"].id,
      requiredInputs: "Funding opportunities, faculty CVs, draft proposals.",
      workflowStages: ["Call Verification", "Faculty Matching", "Internal Compliance Review", "Submission"],
      expectedDeliverables: "Funding circulars, reviewed grant proposals, verified faculty profiles.",
      performanceIndicators: "100% faculty profiles; 100 grant submissions facilitated; 24 funding circulars.",
      targetCompletionDays: 15,
      approvalRequired: true,
      approvalAuthorityId: director.id,
      reportingFrequency: "Monthly",
      completionEvidence: "Submission receipts & verified database audit logs.",
    },
    {
      code: "RESP-RA-002",
      title: "MoU Administration, Medical Education & HEC Compliance Reporting",
      description:
        "Administer partnership MoUs (including medical education collaborations), policy/SOP governance, monthly/quarterly reporting, and HEC compliance.",
      functionalCategory: "Compliance & Administration",
      moduleKey: "mous",
      responsibleUserId: managerRa.id,
      accountableUserId: director.id,
      supportingUserIds: [researchOfficer.id],
      sopId: sopByCode["SOP-ORIC-001"].id,
      requiredInputs: "Draft MoUs, departmental performance logs, HEC compliance checklist.",
      workflowStages: ["Drafting", "Internal Review", "Approval", "Implementation Tracking", "Quarterly Report"],
      expectedDeliverables: "12 monthly reports, 4 quarterly reports, active MoU implementation plans.",
      performanceIndicators: "12 monthly reports; 4 quarterly reports; 100% HEC deadlines met.",
      targetCompletionDays: 21,
      approvalRequired: true,
      approvalAuthorityId: director.id,
      reportingFrequency: "Monthly",
      completionEvidence: "Approved compliance dossier and report archive.",
    },
    {
      code: "RESP-RA-003",
      title: "Intellectual Property Administration & Confidential Disclosures",
      description:
        "Manage invention disclosures, ownership reviews, confidential access controls, and patent/copyright filing coordination.",
      functionalCategory: "Intellectual Property",
      moduleKey: "intellectual_property",
      responsibleUserId: managerRa.id,
      accountableUserId: director.id,
      supportingUserIds: [researchOfficer.id, managerBic.id],
      sopId: sopByCode["SOP-RA-002"].id,
      requiredInputs: "Confidential IDF, inventor details, preliminary prior art search.",
      workflowStages: ["Disclosure Intake", "Prior Art Search", "Ownership Review", "Filing Authorization"],
      expectedDeliverables: "Confidential IP dossiers and filing recommendation memos.",
      performanceIndicators: "10 IP applications facilitated annually.",
      targetCompletionDays: 18,
      approvalRequired: true,
      approvalAuthorityId: director.id,
      reportingFrequency: "Quarterly",
      completionEvidence: "Authorized IP filing recommendation & confidential archive.",
    },
    {
      code: "RESP-RO-001",
      title: "Research Intelligence, Funding Discovery & Preliminary Patent Searches",
      description:
        "Identify monthly funding opportunities, prepare verified research intelligence briefs, perform preliminary prior art searches, and map SDG alignment.",
      functionalCategory: "Research Intelligence",
      moduleKey: "research_intelligence",
      responsibleUserId: researchOfficer.id,
      accountableUserId: managerRa.id,
      supportingUserIds: [],
      sopId: sopByCode["SOP-RA-001"].id,
      requiredInputs: "Sponsor portals, academic literature databases, patent registries.",
      workflowStages: ["Discovery", "Source Verification", "Brief Drafting", "Manager Review"],
      expectedDeliverables: "10 funding opportunities/month; 4 research intelligence briefs/month.",
      performanceIndicators: "10 funding opportunities/month; 4 research briefs/month; >=95% timely delivery.",
      targetCompletionDays: 7,
      approvalRequired: true,
      approvalAuthorityId: managerRa.id,
      reportingFrequency: "Weekly",
      completionEvidence: "Reviewed intelligence briefs with cited sources.",
    },
    {
      code: "RESP-RO-002",
      title: "Database Verification, FYP Documentation & Meeting Minutes",
      description:
        "Perform weekly faculty & project database verification, monitor deadlines, and issue meeting minutes with action-item tasks within 2 working days.",
      functionalCategory: "Data & Documentation",
      moduleKey: "tasks",
      responsibleUserId: researchOfficer.id,
      accountableUserId: managerRa.id,
      supportingUserIds: [],
      sopId: sopByCode["SOP-BIC-001"].id,
      requiredInputs: "Meeting recordings/notes, faculty updates, FYP intake sheets.",
      workflowStages: ["Data Audit", "Gap Logging", "Minutes Drafting", "Action Task Creation"],
      expectedDeliverables: "Weekly DB verification logs; meeting minutes within 2 working days.",
      performanceIndicators: "Weekly DB updates; 100% assigned data completeness; meeting docs within 2 working days.",
      targetCompletionDays: 2,
      approvalRequired: true,
      approvalAuthorityId: managerRa.id,
      reportingFrequency: "Weekly",
      completionEvidence: "Approved meeting minutes & verification checklist.",
    },
  ];

  const insertedResps = await db
    .insert(responsibilities)
    .values(
      respDefs.map((r) => ({
        ...r,
        institutionId: shu.id,
        escalationRuleId: defaultEscalation.id,
        isDemo: true,
      }))
    )
    .returning();

  const respByCode = Object.fromEntries(insertedResps.map((r) => [r.code, r]));

  // 9. Initial Configurable KPIs for all 4 ORIC Staff (Section 28)
  const kpiDefs = [
    // Director ORIC
    {
      code: "KPI-DIR-01",
      title: "Strategic Industry & International Partnerships Progressed",
      responsibleUserId: director.id,
      responsibilityId: respByCode["RESP-DIR-001"].id,
      measurementDefinition: "Count of verified strategic partnerships reaching approved implementation stage (excluding unverified prospects).",
      annualTarget: "12",
      quarterlyTarget: "3",
      actualAchievement: "0",
      unit: "partnerships",
      evidenceSource: "Approved MoU & Implementation Plan Registry",
      weightPercent: "25",
      reportingFrequency: "Quarterly",
      reviewingAuthorityId: director.id,
      approvalStatus: "approved",
    },
    {
      code: "KPI-DIR-02",
      title: "Institutional Funding & VC Engagement Initiatives",
      responsibleUserId: director.id,
      responsibilityId: respByCode["RESP-DIR-001"].id,
      measurementDefinition: "Verified institutional funding proposals and structured VC engagement pipelines reviewed.",
      annualTarget: "10",
      quarterlyTarget: "3",
      actualAchievement: "0",
      unit: "initiatives",
      evidenceSource: "Verified Grant & Investor Interaction Logs",
      weightPercent: "25",
      reportingFrequency: "Quarterly",
      reviewingAuthorityId: director.id,
      approvalStatus: "approved",
    },
    // Manager BIC (Section 28 exact targets)
    {
      code: "KPI-BIC-01",
      title: "Academic Projects Screened",
      responsibleUserId: managerBic.id,
      responsibilityId: respByCode["RESP-BIC-001"].id,
      measurementDefinition: "Total unique academic/FYP projects screened for innovation and commercialization potential.",
      annualTarget: "500",
      quarterlyTarget: "125",
      actualAchievement: "0",
      unit: "projects",
      evidenceSource: "Academic Project Screening Register",
      weightPercent: "15",
      reportingFrequency: "Monthly",
      reviewingAuthorityId: director.id,
      approvalStatus: "approved",
    },
    {
      code: "KPI-BIC-02",
      title: "ERL Assessments Completed",
      responsibleUserId: managerBic.id,
      responsibilityId: respByCode["RESP-BIC-001"].id,
      measurementDefinition: "Completed 9-dimension SHU ERL evaluations with attached supporting evidence.",
      annualTarget: "100",
      quarterlyTarget: "25",
      actualAchievement: "0",
      unit: "assessments",
      evidenceSource: "Approved ERL Assessment Records",
      weightPercent: "15",
      reportingFrequency: "Monthly",
      reviewingAuthorityId: director.id,
      approvalStatus: "approved",
    },
    {
      code: "KPI-BIC-03",
      title: "Commercially Promising Projects Identified",
      responsibleUserId: managerBic.id,
      responsibilityId: respByCode["RESP-BIC-001"].id,
      measurementDefinition: "Projects passing ERL threshold with Director-reviewed commercialization recommendation.",
      annualTarget: "50",
      quarterlyTarget: "13",
      actualAchievement: "0",
      unit: "projects",
      evidenceSource: "Approved ERL & Commercialization Pipeline",
      weightPercent: "15",
      reportingFrequency: "Quarterly",
      reviewingAuthorityId: director.id,
      approvalStatus: "approved",
    },
    {
      code: "KPI-BIC-04",
      title: "Industry-Defined Projects Initiated",
      responsibleUserId: managerBic.id,
      responsibilityId: respByCode["RESP-BIC-003"].id,
      measurementDefinition: "Verified industry problem statements matched to SHU faculty/student project teams.",
      annualTarget: "30",
      quarterlyTarget: "8",
      actualAchievement: "0",
      unit: "projects",
      evidenceSource: "Industry Problem-to-Project Registry",
      weightPercent: "15",
      reportingFrequency: "Quarterly",
      reviewingAuthorityId: director.id,
      approvalStatus: "approved",
    },
    {
      code: "KPI-BIC-05",
      title: "Prototypes Advanced & Industry Pilots Executed",
      responsibleUserId: managerBic.id,
      responsibilityId: respByCode["RESP-BIC-003"].id,
      measurementDefinition: "20 prototypes advanced and 10 industry/hospital pilots executed with ethics compliance.",
      annualTarget: "30",
      quarterlyTarget: "8",
      actualAchievement: "0",
      unit: "milestones",
      evidenceSource: "Prototype & Pilot Validation Dossiers",
      weightPercent: "20",
      reportingFrequency: "Quarterly",
      reviewingAuthorityId: director.id,
      approvalStatus: "approved",
    },
    {
      code: "KPI-BIC-06",
      title: "Startups Inducted into BIC",
      responsibleUserId: managerBic.id,
      responsibilityId: respByCode["RESP-BIC-002"].id,
      measurementDefinition: "Startups formally onboarded into SHU BIC (target: 15 inducted, 5 reaching initial revenue).",
      annualTarget: "15",
      quarterlyTarget: "4",
      actualAchievement: "0",
      unit: "startups",
      evidenceSource: "BIC Onboarding Register",
      weightPercent: "20",
      reportingFrequency: "Quarterly",
      reviewingAuthorityId: director.id,
      approvalStatus: "approved",
    },
    // Manager Research & Administration (Section 28 exact targets)
    {
      code: "KPI-RA-01",
      title: "Faculty Research Profiles Completed (%)",
      responsibleUserId: managerRa.id,
      responsibilityId: respByCode["RESP-RA-001"].id,
      measurementDefinition: "Percentage of active SHU faculty with verified research profiles in OMPS.",
      annualTarget: "100",
      quarterlyTarget: "100",
      actualAchievement: "0",
      unit: "%",
      evidenceSource: "Verified Faculty Research Database",
      weightPercent: "20",
      reportingFrequency: "Monthly",
      reviewingAuthorityId: director.id,
      approvalStatus: "approved",
    },
    {
      code: "KPI-RA-02",
      title: "Research Grant Submissions Facilitated",
      responsibleUserId: managerRa.id,
      responsibilityId: respByCode["RESP-RA-001"].id,
      measurementDefinition: "Total verified faculty grant proposals reviewed and submitted through ORIC.",
      annualTarget: "100",
      quarterlyTarget: "25",
      actualAchievement: "0",
      unit: "submissions",
      evidenceSource: "Grant Management Submission Receipts",
      weightPercent: "25",
      reportingFrequency: "Monthly",
      reviewingAuthorityId: director.id,
      approvalStatus: "approved",
    },
    {
      code: "KPI-RA-03",
      title: "Funding Opportunity Circulars Issued",
      responsibleUserId: managerRa.id,
      responsibilityId: respByCode["RESP-RA-001"].id,
      measurementDefinition: "Verified funding circulars disseminated to SHU faculty (2 per month).",
      annualTarget: "24",
      quarterlyTarget: "6",
      actualAchievement: "0",
      unit: "circulars",
      evidenceSource: "ORIC Correspondence & Circular Archive",
      weightPercent: "15",
      reportingFrequency: "Monthly",
      reviewingAuthorityId: director.id,
      approvalStatus: "approved",
    },
    {
      code: "KPI-RA-04",
      title: "IP Applications Facilitated",
      responsibleUserId: managerRa.id,
      responsibilityId: respByCode["RESP-RA-003"].id,
      measurementDefinition: "Invention disclosures processed through prior art review and authorized for filing.",
      annualTarget: "10",
      quarterlyTarget: "3",
      actualAchievement: "0",
      unit: "applications",
      evidenceSource: "Confidential IP Filing Registry",
      weightPercent: "20",
      reportingFrequency: "Quarterly",
      reviewingAuthorityId: director.id,
      approvalStatus: "approved",
    },
    {
      code: "KPI-RA-05",
      title: "Monthly & Quarterly ORIC Reports + 100% HEC Deadlines",
      responsibleUserId: managerRa.id,
      responsibilityId: respByCode["RESP-RA-002"].id,
      measurementDefinition: "12 monthly reports, 4 quarterly reports, and 100% on-time HEC compliance submissions.",
      annualTarget: "16",
      quarterlyTarget: "4",
      actualAchievement: "0",
      unit: "reports",
      evidenceSource: "Approved Reports & HEC Compliance Calendar",
      weightPercent: "20",
      reportingFrequency: "Monthly",
      reviewingAuthorityId: director.id,
      approvalStatus: "approved",
    },
    // Research Officer (Section 28 exact targets)
    {
      code: "KPI-RO-01",
      title: "Funding Opportunities Identified (Annualized 10/month)",
      responsibleUserId: researchOfficer.id,
      responsibilityId: respByCode["RESP-RO-001"].id,
      measurementDefinition: "Verified funding calls logged with complete eligibility, deadline, and faculty match.",
      annualTarget: "120",
      quarterlyTarget: "30",
      actualAchievement: "0",
      unit: "opportunities",
      evidenceSource: "Verified Funding Opportunity Database",
      weightPercent: "30",
      reportingFrequency: "Monthly",
      reviewingAuthorityId: managerRa.id,
      approvalStatus: "approved",
    },
    {
      code: "KPI-RO-02",
      title: "Research Intelligence Briefs Produced (4/month)",
      responsibleUserId: researchOfficer.id,
      responsibilityId: respByCode["RESP-RO-001"].id,
      measurementDefinition: "Source-referenced intelligence briefs reviewed by Manager R&A.",
      annualTarget: "48",
      quarterlyTarget: "12",
      actualAchievement: "0",
      unit: "briefs",
      evidenceSource: "Research Intelligence Repository",
      weightPercent: "30",
      reportingFrequency: "Monthly",
      reviewingAuthorityId: managerRa.id,
      approvalStatus: "approved",
    },
    {
      code: "KPI-RO-03",
      title: "Weekly Database Updates & Meeting Docs Within 2 Working Days",
      responsibleUserId: researchOfficer.id,
      responsibilityId: respByCode["RESP-RO-002"].id,
      measurementDefinition: "Weekly DB verification logs completed with 100% assigned data completeness and >=95% timely delivery.",
      annualTarget: "52",
      quarterlyTarget: "13",
      actualAchievement: "0",
      unit: "weeks",
      evidenceSource: "Audit Logs & Approved Meeting Minutes",
      weightPercent: "40",
      reportingFrequency: "Weekly",
      reviewingAuthorityId: managerRa.id,
      approvalStatus: "approved",
    },
  ];

  const insertedKpis = await db
    .insert(kpis)
    .values(
      kpiDefs.map((k) => ({
        ...k,
        institutionId: shu.id,
        fiscalYear: "2026-27",
        isDemo: true,
      }))
    )
    .returning();
  const kpiByCode = Object.fromEntries(insertedKpis.map((k) => [k.code, k]));

  // 10. Demo Workflow Instances & Operational Tasks across all 10 required initiative categories (Section 35)
  const now = new Date();
  const daysFromNow = (d: number) => new Date(now.getTime() + d * 24 * 60 * 60 * 1000);

  const [wfLab] = await db
    .insert(workflowInstances)
    .values({
      institutionId: shu.id,
      sopTemplateId: sopByCode["SOP-ORIC-001"].id,
      responsibilityId: respByCode["RESP-RA-002"].id,
      title: "[DEMO] Pharmaceutical Stability Lab Testing Collaboration Scoping",
      initiativeCategory: "Laboratory testing collaboration",
      currentStageIndex: 1,
      status: "active",
      initiatedById: director.id,
      isDemo: true,
    })
    .returning();

  const [wfHospital] = await db
    .insert(workflowInstances)
    .values({
      institutionId: shu.id,
      sopTemplateId: sopByCode["SOP-BIC-002"].id,
      responsibilityId: respByCode["RESP-BIC-003"].id,
      title: "[DEMO] Hospital Telemetry Pilot Ethics & Protocol Readiness",
      initiativeCategory: "Hospital pilot projects",
      currentStageIndex: 0,
      status: "active",
      initiatedById: managerBic.id,
      isDemo: true,
    })
    .returning();

  const demoTasks = await db
    .insert(tasks)
    .values([
      {
        institutionId: shu.id,
        taskCode: "TSK-2026-0001",
        title: "[DEMO] Compile SHU Analytical Lab Equipment & Calibration Capability Brief",
        description:
          "Fictional demo task: Prepare capability summary for prospective laboratory testing collaboration (no agreement signed).",
        responsibilityId: respByCode["RESP-RA-002"].id,
        workflowInstanceId: wfLab.id,
        parentProjectType: "Laboratory testing collaboration",
        parentProjectName: "Demo Lab Testing Collaboration",
        assignedToId: researchOfficer.id,
        accountableManagerId: managerRa.id,
        category: "Laboratory testing collaboration",
        priority: "high",
        status: "submitted_for_review",
        startDate: daysFromNow(-6),
        dueDate: daysFromNow(2),
        estimatedHours: "6",
        requiredInputs: "Pharmacy lab equipment list & calibration dates.",
        checklistJson: [
          { id: "c1", label: "Collect HPLC & spectrophotometer calibration status", done: true },
          { id: "c2", label: "Verify faculty lab supervisor availability", done: true },
          { id: "c3", label: "Submit brief to Manager R&A for review", done: true },
        ],
        expectedDeliverable: "Verified Lab Capability Brief (PDF)",
        completionCriteria: "Reviewed and approved by Manager Research & Administration.",
        progressPercent: 90,
        approvalRequired: true,
        approvalAuthorityId: managerRa.id,
        completionEvidence: "Draft capability brief uploaded to OMPS Document Repository.",
        kpiId: kpiByCode["KPI-RO-03"].id,
        isDemo: true,
        createdById: managerRa.id,
      },
      {
        institutionId: shu.id,
        taskCode: "TSK-2026-0002",
        title: "[DEMO] Industrial Product Development Needs Assessment (Karachi Packaging Sector)",
        description:
          "Fictional demo task: Document preliminary technical requirements for biodegradable packaging prototype scoping.",
        responsibilityId: respByCode["RESP-BIC-003"].id,
        parentProjectType: "Industrial product development",
        parentProjectName: "Demo Biodegradable Packaging Study",
        assignedToId: managerBic.id,
        accountableManagerId: director.id,
        category: "Industrial product development",
        priority: "medium",
        status: "in_progress",
        startDate: daysFromNow(-4),
        dueDate: daysFromNow(5),
        estimatedHours: "10",
        expectedDeliverable: "Industry Problem Definition Sheet",
        completionCriteria: "Technical & business requirements documented and reviewed.",
        progressPercent: 45,
        approvalRequired: true,
        approvalAuthorityId: director.id,
        kpiId: kpiByCode["KPI-BIC-04"].id,
        isDemo: true,
        createdById: director.id,
      },
      {
        institutionId: shu.id,
        taskCode: "TSK-2026-0003",
        title: "[DEMO] Hospital Pilot Ethics & Data Protection Pre-Validation Checklist",
        description:
          "Fictional demo task: Verify IRB ethics requirements and synthetic data safeguards before any hospital pilot testing (not clinically validated).",
        responsibilityId: respByCode["RESP-BIC-003"].id,
        workflowInstanceId: wfHospital.id,
        parentProjectType: "Hospital pilot projects",
        parentProjectName: "Demo Biomedical Telemetry Prototype",
        assignedToId: managerBic.id,
        accountableManagerId: director.id,
        category: "Hospital pilot projects",
        priority: "critical",
        status: "overdue",
        startDate: daysFromNow(-12),
        dueDate: daysFromNow(-3),
        estimatedHours: "12",
        expectedDeliverable: "Signed Ethics & Clinical Governance Checklist",
        completionCriteria: "Ethics & regulatory review approved by Director ORIC.",
        progressPercent: 60,
        approvalRequired: true,
        approvalAuthorityId: director.id,
        delayReason: "Awaiting departmental ethics committee checklist template.",
        escalationLevel: 2,
        kpiId: kpiByCode["KPI-BIC-05"].id,
        isDemo: true,
        createdById: director.id,
      },
      {
        institutionId: shu.id,
        taskCode: "TSK-2026-0004",
        title: "[DEMO] Medical Education Collaboration Concept Note & Curriculum Alignment",
        description:
          "Fictional demo task: Draft internal concept note for prospective clinical simulation training collaboration.",
        responsibilityId: respByCode["RESP-RA-002"].id,
        parentProjectType: "Medical education collaboration",
        parentProjectName: "Demo Clinical Simulation Initiative",
        assignedToId: managerRa.id,
        accountableManagerId: director.id,
        category: "Medical education collaboration",
        priority: "medium",
        status: "assigned",
        startDate: daysFromNow(-1),
        dueDate: daysFromNow(9),
        estimatedHours: "8",
        expectedDeliverable: "Reviewed Concept Note & Departmental Sign-off",
        completionCriteria: "Endorsed by Biosciences & Director ORIC.",
        progressPercent: 15,
        approvalRequired: true,
        approvalAuthorityId: director.id,
        isDemo: true,
        createdById: director.id,
      },
      {
        institutionId: shu.id,
        taskCode: "TSK-2026-0005",
        title: "[DEMO] Karachi Pharma & Healthcare Industry Engagement Outreach Plan",
        description:
          "Fictional demo task: Prepare quarterly target list of industry prospects for exploratory ORIC meetings.",
        responsibilityId: respByCode["RESP-DIR-001"].id,
        parentProjectType: "Industry engagement",
        parentProjectName: "Demo Q3 Industry Outreach",
        assignedToId: director.id,
        accountableManagerId: director.id,
        supportingUserIds: [managerBic.id, researchOfficer.id],
        category: "Industry engagement",
        priority: "high",
        status: "in_progress",
        startDate: daysFromNow(-5),
        dueDate: daysFromNow(6),
        estimatedHours: "6",
        expectedDeliverable: "Prioritized Industry Outreach Schedule",
        completionCriteria: "20 target organizations mapped with relationship owners.",
        progressPercent: 50,
        approvalRequired: false,
        kpiId: kpiByCode["KPI-DIR-01"].id,
        isDemo: true,
        createdById: director.id,
      },
      {
        institutionId: shu.id,
        taskCode: "TSK-2026-0006",
        title: "[DEMO] Islamic Entrepreneurship & Ethical FinTech Bootcamp Curriculum Design",
        description:
          "Fictional demo task: Outline mentoring curriculum and Shariah-compliant startup evaluation rubric for BIC cohort.",
        responsibilityId: respByCode["RESP-BIC-002"].id,
        parentProjectType: "Islamic entrepreneurship",
        parentProjectName: "Demo Ethical Startup Track",
        assignedToId: managerBic.id,
        accountableManagerId: director.id,
        category: "Islamic entrepreneurship",
        priority: "medium",
        status: "accepted",
        startDate: daysFromNow(0),
        dueDate: daysFromNow(14),
        estimatedHours: "10",
        expectedDeliverable: "Bootcamp Syllabus & Mentor Guide",
        completionCriteria: "Approved by Director ORIC for upcoming cohort.",
        progressPercent: 20,
        approvalRequired: true,
        approvalAuthorityId: director.id,
        kpiId: kpiByCode["KPI-BIC-06"].id,
        isDemo: true,
        createdById: director.id,
      },
      {
        institutionId: shu.id,
        taskCode: "TSK-2026-0007",
        title: "[DEMO] Venture Capital & Angel Investor Landscape Mapping (Pakistan)",
        description:
          "Fictional demo task: Compile verified directory of active seed/VC funds interested in health-tech and biotech startups.",
        responsibilityId: respByCode["RESP-DIR-001"].id,
        parentProjectType: "Venture capital engagement",
        parentProjectName: "Demo VC Readiness Pipeline",
        assignedToId: researchOfficer.id,
        accountableManagerId: managerRa.id,
        category: "Venture capital engagement",
        priority: "medium",
        status: "in_progress",
        startDate: daysFromNow(-3),
        dueDate: daysFromNow(4),
        estimatedHours: "8",
        expectedDeliverable: "Verified VC & Angel Sector Matrix",
        completionCriteria: "Minimum 15 funds profiled with sector focus and ticket range.",
        progressPercent: 65,
        approvalRequired: true,
        approvalAuthorityId: director.id,
        kpiId: kpiByCode["KPI-DIR-02"].id,
        isDemo: true,
        createdById: director.id,
      },
      {
        institutionId: shu.id,
        taskCode: "TSK-2026-0008",
        title: "[DEMO] Monthly National & International Faculty Research Funding Circular",
        description:
          "Fictional demo task: Verify upcoming research grant calls and match against SHU faculty expertise.",
        responsibilityId: respByCode["RESP-RA-001"].id,
        parentProjectType: "Faculty research funding",
        parentProjectName: "Demo Monthly Funding Circular",
        assignedToId: researchOfficer.id,
        accountableManagerId: managerRa.id,
        category: "Faculty research funding",
        priority: "high",
        status: "overdue",
        startDate: daysFromNow(-10),
        dueDate: daysFromNow(-6),
        estimatedHours: "5",
        expectedDeliverable: "Verified Funding Circular Draft (10 calls)",
        completionCriteria: "All source URLs verified and matched to faculty departments.",
        progressPercent: 75,
        approvalRequired: true,
        approvalAuthorityId: managerRa.id,
        delayReason: "Pending verification of two international call eligibility rules.",
        escalationLevel: 3,
        kpiId: kpiByCode["KPI-RO-01"].id,
        recurrenceRule: "monthly",
        isDemo: true,
        createdById: managerRa.id,
      },
      {
        institutionId: shu.id,
        taskCode: "TSK-2026-0009",
        title: "[DEMO] Spring FYP Batch Screening & Preliminary ERL Triage",
        description:
          "Fictional demo task: Audit incoming student FYP abstracts for completeness and shortlist candidates for ERL scoring.",
        responsibilityId: respByCode["RESP-BIC-001"].id,
        parentProjectType: "Academic project commercialization",
        parentProjectName: "Demo FYP Commercialization Intake",
        assignedToId: managerBic.id,
        accountableManagerId: director.id,
        supportingUserIds: [researchOfficer.id],
        category: "Academic project commercialization",
        priority: "high",
        status: "in_progress",
        startDate: daysFromNow(-5),
        dueDate: daysFromNow(7),
        estimatedHours: "14",
        expectedDeliverable: "Screened FYP Shortlist & Missing-Data Action List",
        completionCriteria: "All incomplete abstracts flagged and follow-up tasks created.",
        progressPercent: 40,
        approvalRequired: true,
        approvalAuthorityId: director.id,
        kpiId: kpiByCode["KPI-BIC-01"].id,
        isDemo: true,
        createdById: director.id,
      },
      {
        institutionId: shu.id,
        taskCode: "TSK-2026-0010",
        title: "[DEMO] Confidential Preliminary Prior Art Screening (Invention Disclosure Sample)",
        description:
          "Fictional demo task: Execute confidential prior art literature check for sample pharmaceutical formulation disclosure.",
        responsibilityId: respByCode["RESP-RA-003"].id,
        parentProjectType: "Intellectual property management",
        parentProjectName: "Demo IP Disclosure IDF-DEMO-01",
        assignedToId: managerRa.id,
        accountableManagerId: director.id,
        category: "Intellectual property management",
        priority: "high",
        status: "awaiting_information",
        startDate: daysFromNow(-4),
        dueDate: daysFromNow(8),
        estimatedHours: "8",
        expectedDeliverable: "Confidential Prior Art & Ownership Review Memo",
        completionCriteria: "Inventor ownership share form received and prior art documented.",
        progressPercent: 30,
        approvalRequired: true,
        approvalAuthorityId: director.id,
        kpiId: kpiByCode["KPI-RA-04"].id,
        isDemo: true,
        createdById: director.id,
      },
    ])
    .returning();

  // Add sample subtasks to the first task
  await db.insert(taskSubtasks).values([
    {
      taskId: demoTasks[0].id,
      title: "Verify Pharmacy lab equipment inventory sheet",
      isDone: true,
      assignedToId: researchOfficer.id,
      dueDate: daysFromNow(-2),
    },
    {
      taskId: demoTasks[0].id,
      title: "Confirm calibration certificate expiry dates",
      isDone: true,
      assignedToId: researchOfficer.id,
      dueDate: daysFromNow(-1),
    },
  ]);

  // 11. Sample Documents (1 Internal Evidence + 1 Confidential IP Disclosure for RBAC verification)
  const uploadDir = path.resolve(process.cwd(), process.env.UPLOAD_DIR || "./storage/uploads");
  fs.mkdirSync(uploadDir, { recursive: true });

  const internalContent = Buffer.from(
    "SALIM HABIB UNIVERSITY - ORIC [FICTIONAL DEMO DOCUMENT]\n" +
      "Document: Analytical Lab Capability Brief (Demo)\n" +
      "Notice: Fictional demonstration artifact for OMPS Phase 1 testing. Not a signed agreement.\n"
  );
  const internalFilePath = path.join(uploadDir, "demo-lab-capability-brief-v1.txt");
  fs.writeFileSync(internalFilePath, internalContent);

  const [docInternal] = await db
    .insert(documents)
    .values({
      institutionId: shu.id,
      docCode: "DOC-2026-0001",
      title: "[DEMO] SHU Analytical Lab Capability Brief",
      description: "Fictional supporting evidence linked to TSK-2026-0001.",
      category: "Evidence",
      classification: "internal",
      allowedUserIds: [director.id, managerRa.id, researchOfficer.id],
      uploadedById: researchOfficer.id,
      linkedEntityType: "task",
      linkedEntityId: demoTasks[0].id,
      isDemo: true,
    })
    .returning();

  await db.insert(documentVersions).values({
    documentId: docInternal.id,
    versionNumber: 1,
    fileName: "demo-lab-capability-brief-v1.txt",
    mimeType: "text/plain",
    sizeBytes: internalContent.length,
    storagePath: internalFilePath,
    sha256: crypto.createHash("sha256").update(internalContent).digest("hex"),
    uploadedById: researchOfficer.id,
    changeNotes: "Initial demo evidence upload",
  });

  const confidentialContent = Buffer.from(
    "CONFIDENTIAL - SALIM HABIB UNIVERSITY ORIC [FICTIONAL DEMO RECORD]\n" +
      "Document: Sample Invention Disclosure IDF-DEMO-01\n" +
      "Classification: CONFIDENTIAL - Restricted to Director ORIC & Manager R&A.\n"
  );
  const confFilePath = path.join(uploadDir, "demo-idf-confidential-v1.txt");
  fs.writeFileSync(confFilePath, confidentialContent);

  const [docConf] = await db
    .insert(documents)
    .values({
      institutionId: shu.id,
      docCode: "DOC-2026-0002",
      title: "[DEMO] Confidential Invention Disclosure Sample (IDF-DEMO-01)",
      description:
        "Fictional confidential IP disclosure used to verify backend confidential access controls.",
      category: "Intellectual Property",
      classification: "confidential",
      allowedUserIds: [director.id, managerRa.id],
      uploadedById: managerRa.id,
      linkedEntityType: "task",
      linkedEntityId: demoTasks[9].id,
      isDemo: true,
    })
    .returning();

  await db.insert(documentVersions).values({
    documentId: docConf.id,
    versionNumber: 1,
    fileName: "demo-idf-confidential-v1.txt",
    mimeType: "text/plain",
    sizeBytes: confidentialContent.length,
    storagePath: confFilePath,
    sha256: crypto.createHash("sha256").update(confidentialContent).digest("hex"),
    uploadedById: managerRa.id,
    changeNotes: "Confidential IP intake demo file",
  });

  // 12. Initial Notifications (Reflecting real pending review & overdue escalations)
  await db.insert(notifications).values([
    {
      institutionId: shu.id,
      userId: managerRa.id,
      type: "approval_pending",
      severity: "info",
      title: "Task Submitted for Your Approval: TSK-2026-0001",
      message:
        "Huriam Naeem submitted '[DEMO] Compile SHU Analytical Lab Equipment & Calibration Capability Brief' with evidence for review.",
      linkUrl: "/tasks",
      entityType: "task",
      entityId: demoTasks[0].id,
    },
    {
      institutionId: shu.id,
      userId: director.id,
      type: "overdue_escalation",
      severity: "critical",
      title: "Escalation (+5d Overdue): TSK-2026-0008",
      message:
        "'[DEMO] Monthly National & International Faculty Research Funding Circular' is 6 days overdue and requires Director intervention.",
      linkUrl: "/tasks",
      entityType: "task",
      entityId: demoTasks[7].id,
    },
    {
      institutionId: shu.id,
      userId: director.id,
      type: "overdue_escalation",
      severity: "warning",
      title: "Escalation (+2d Overdue): TSK-2026-0003",
      message:
        "'[DEMO] Hospital Pilot Ethics & Data Protection Pre-Validation Checklist' assigned to Dr. Rehan Butt is 3 days overdue.",
      linkUrl: "/tasks",
      entityType: "task",
      entityId: demoTasks[2].id,
    },
    {
      institutionId: shu.id,
      userId: industryPartnerUser.id,
      type: "system",
      severity: "info",
      title: "Welcome to SHU ORIC Partner Portal",
      message: "You will only see projects and documents explicitly shared with your account.",
      linkUrl: "/",
    },
  ]);

  // 13. Initial Audit Log Entry
  await db.insert(auditLogs).values({
    institutionId: shu.id,
    actorId: director.id,
    actorEmail: director.email,
    action: "SYSTEM_SEED",
    entityType: "institution",
    entityId: shu.id,
    summary:
      "Initialized SHU ORIC OMPS Phase 1 database with 14 roles, 5 SOP workflows, 10 responsibilities, 16 KPIs, and clearly labelled DEMO records.",
  });
}

if (require.main === module) {
  seedDatabase()
    .then(() => {
      console.log("SHU ORIC OMPS database seeded successfully.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Failed to seed database:", err);
      process.exit(1);
    });
}
