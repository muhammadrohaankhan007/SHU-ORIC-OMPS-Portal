import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  tasks,
  users,
  responsibilities,
  kpis,
  notifications,
  taskSubtasks,
  taskComments,
  taskApprovals,
  documents,
  TASK_PRIORITIES,
  TASK_STATUSES,
} from "@/db";
import { getSessionUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

const createTaskSchema = z.object({
  title: z.string().min(3),
  description: z.string().default(""),
  responsibilityId: z.string().uuid().nullable().optional(),
  parentProjectType: z.string().nullable().optional(),
  parentProjectName: z.string().nullable().optional(),
  assignedToId: z.string().uuid(),
  accountableManagerId: z.string().uuid(),
  supportingUserIds: z.array(z.string().uuid()).default([]),
  category: z.string().default("General"),
  priority: z.enum(TASK_PRIORITIES).default("medium"),
  status: z.enum(TASK_STATUSES).default("assigned"),
  startDate: z.string().nullable().optional(),
  dueDate: z.string(),
  estimatedHours: z.string().default("4"),
  requiredInputs: z.string().default(""),
  expectedDeliverable: z.string().default(""),
  completionCriteria: z.string().default(""),
  approvalRequired: z.boolean().default(true),
  approvalAuthorityId: z.string().uuid().nullable().optional(),
  kpiId: z.string().uuid().nullable().optional(),
  recurrenceRule: z.string().nullable().optional(),
  checklistJson: z
    .array(z.object({ id: z.string(), label: z.string(), done: z.boolean() }))
    .default([]),
});

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  const { errorResponse, scope } = requirePermission(user, "tasks", "view");
  if (errorResponse || !user) return errorResponse!;

  const url = new URL(request.url);
  const statusFilter = url.searchParams.get("status");
  const assigneeFilter = url.searchParams.get("assigneeId");
  const hideDemo = url.searchParams.get("hideDemo") === "true";

  const [allTasks, allUsers, allResps, allKpis, allSubtasks, allComments, allApprovals, allDocs] =
    await Promise.all([
      db
        .select()
        .from(tasks)
        .where(eq(tasks.institutionId, user.institutionId))
        .orderBy(desc(tasks.createdAt)),
      db
        .select({ id: users.id, fullName: users.fullName, designation: users.designation, reportsToId: users.reportsToId })
        .from(users)
        .where(eq(users.institutionId, user.institutionId)),
      db
        .select({ id: responsibilities.id, code: responsibilities.code, title: responsibilities.title })
        .from(responsibilities)
        .where(eq(responsibilities.institutionId, user.institutionId)),
      db
        .select({ id: kpis.id, code: kpis.code, title: kpis.title })
        .from(kpis)
        .where(eq(kpis.institutionId, user.institutionId)),
      db.select().from(taskSubtasks),
      db.select().from(taskComments).orderBy(desc(taskComments.createdAt)),
      db.select().from(taskApprovals).orderBy(desc(taskApprovals.createdAt)),
      db.select().from(documents).where(eq(documents.institutionId, user.institutionId)),
    ]);

  const userMap = Object.fromEntries(allUsers.map((u) => [u.id, u]));
  const respMap = Object.fromEntries(allResps.map((r) => [r.id, r]));
  const kpiMap = Object.fromEntries(allKpis.map((k) => [k.id, k]));

  let filtered = allTasks;
  if (hideDemo) filtered = filtered.filter((t) => !t.isDemo);

  if (scope === "own" || user.isExternal) {
    filtered = filtered.filter(
      (t) =>
        t.assignedToId === user.id ||
        t.supportingUserIds.includes(user.id) ||
        t.createdById === user.id
    );
  } else if (scope === "department") {
    const directReports = allUsers.filter((u) => u.reportsToId === user.id).map((u) => u.id);
    filtered = filtered.filter(
      (t) =>
        t.assignedToId === user.id ||
        t.accountableManagerId === user.id ||
        t.approvalAuthorityId === user.id ||
        directReports.includes(t.assignedToId)
    );
  }

  if (statusFilter && statusFilter !== "all") {
    filtered = filtered.filter((t) => t.status === statusFilter);
  }
  if (assigneeFilter && assigneeFilter !== "all") {
    filtered = filtered.filter((t) => t.assignedToId === assigneeFilter);
  }

  const enriched = filtered.map((t) => ({
    ...t,
    assignee: userMap[t.assignedToId] ?? null,
    accountableManager: userMap[t.accountableManagerId] ?? null,
    approvalAuthority: t.approvalAuthorityId ? userMap[t.approvalAuthorityId] ?? null : null,
    responsibility: t.responsibilityId ? respMap[t.responsibilityId] ?? null : null,
    kpi: t.kpiId ? kpiMap[t.kpiId] ?? null : null,
    subtasks: allSubtasks.filter((s) => s.taskId === t.id),
    comments: allComments
      .filter((c) => c.taskId === t.id)
      .map((c) => ({ ...c, authorName: userMap[c.authorId]?.fullName ?? "User" })),
    approvals: allApprovals
      .filter((a) => a.taskId === t.id)
      .map((a) => ({ ...a, reviewerName: userMap[a.reviewerId]?.fullName ?? "Reviewer" })),
    linkedDocuments: allDocs
      .filter((d) => d.linkedEntityType === "task" && d.linkedEntityId === t.id)
      .map((d) => ({ id: d.id, docCode: d.docCode, title: d.title, classification: d.classification })),
  }));

  return NextResponse.json({ tasks: enriched });
}

export async function POST(request: Request) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "tasks", "create");
  if (errorResponse || !actor) return errorResponse!;

  const body = await request.json();
  const parsed = createTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid task payload" }, { status: 400 });
  }

  // Enforce approval gating even on creation
  if (parsed.data.status === "completed" && parsed.data.approvalRequired) {
    return NextResponse.json(
      { error: "Approval-gated tasks cannot be created directly in completed status." },
      { status: 400 }
    );
  }

  const existing = await db
    .select({ id: tasks.id })
    .from(tasks)
    .where(eq(tasks.institutionId, actor.institutionId));
  const taskCode = `TSK-${new Date().getFullYear()}-${String(existing.length + 1).padStart(4, "0")}`;

  const [created] = await db
    .insert(tasks)
    .values({
      institutionId: actor.institutionId,
      taskCode,
      title: parsed.data.title,
      description: parsed.data.description,
      responsibilityId: parsed.data.responsibilityId ?? null,
      parentProjectType: parsed.data.parentProjectType ?? null,
      parentProjectName: parsed.data.parentProjectName ?? null,
      assignedToId: parsed.data.assignedToId,
      accountableManagerId: parsed.data.accountableManagerId,
      supportingUserIds: parsed.data.supportingUserIds,
      category: parsed.data.category,
      priority: parsed.data.priority,
      status: parsed.data.status,
      startDate: parsed.data.startDate ? new Date(parsed.data.startDate) : new Date(),
      dueDate: new Date(parsed.data.dueDate),
      estimatedHours: parsed.data.estimatedHours,
      requiredInputs: parsed.data.requiredInputs,
      expectedDeliverable: parsed.data.expectedDeliverable,
      completionCriteria: parsed.data.completionCriteria,
      approvalRequired: parsed.data.approvalRequired,
      approvalAuthorityId: parsed.data.approvalRequired
        ? parsed.data.approvalAuthorityId ?? parsed.data.accountableManagerId
        : null,
      kpiId: parsed.data.kpiId ?? null,
      recurrenceRule: parsed.data.recurrenceRule ?? null,
      checklistJson: parsed.data.checklistJson,
      createdById: actor.id,
      isDemo: false,
    })
    .returning();

  await db.insert(notifications).values({
    institutionId: actor.institutionId,
    userId: created.assignedToId,
    type: "task_assigned",
    severity: created.priority === "critical" ? "warning" : "info",
    title: `Task Assigned: ${created.taskCode}`,
    message: `${actor.fullName} assigned "${created.title}" to you.`,
    linkUrl: "/tasks",
    entityType: "task",
    entityId: created.id,
  });

  await recordAudit({
    institutionId: actor.institutionId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: "TASK_CREATED",
    entityType: "task",
    entityId: created.id,
    summary: `Created task ${created.taskCode}: ${created.title}`,
  });

  return NextResponse.json({ task: created }, { status: 201 });
}
