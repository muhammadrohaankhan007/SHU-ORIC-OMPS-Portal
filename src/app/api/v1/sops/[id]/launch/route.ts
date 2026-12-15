import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  sopTemplates,
  workflowInstances,
  tasks,
  users,
  roles,
  notifications,
} from "@/db";
import { getSessionUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

const launchSchema = z.object({
  title: z.string().min(3),
  responsibilityId: z.string().uuid().nullable().optional(),
  initiativeCategory: z.string().default("General"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "tasks", "create");
  if (errorResponse || !actor) return errorResponse!;

  const { id: sopId } = await context.params;
  const body = await request.json();
  const parsed = launchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Workflow title is required" }, { status: 400 });
  }

  const [sop] = await db
    .select()
    .from(sopTemplates)
    .where(and(eq(sopTemplates.id, sopId), eq(sopTemplates.institutionId, actor.institutionId)))
    .limit(1);

  if (!sop) {
    return NextResponse.json({ error: "SOP template not found" }, { status: 404 });
  }

  const [wf] = await db
    .insert(workflowInstances)
    .values({
      institutionId: actor.institutionId,
      sopTemplateId: sop.id,
      responsibilityId: parsed.data.responsibilityId ?? null,
      title: parsed.data.title,
      initiativeCategory: parsed.data.initiativeCategory,
      initiatedById: actor.id,
      status: "active",
      isDemo: false,
    })
    .returning();

  // Map role slugs to staff users for auto-assignment
  const staffRows = await db
    .select({
      id: users.id,
      reportsToId: users.reportsToId,
      roleSlug: roles.slug,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(eq(users.institutionId, actor.institutionId));

  const userByRole = (slug: string) =>
    staffRows.find((u) => u.roleSlug === slug) ?? staffRows.find((u) => u.id === actor.id) ?? staffRows[0];
  const director = staffRows.find((u) => u.roleSlug === "director_oric") ?? userByRole("director_oric");

  const existingTasks = await db
    .select({ id: tasks.id })
    .from(tasks)
    .where(eq(tasks.institutionId, actor.institutionId));
  let seq = existingTasks.length + 1;
  const year = new Date().getFullYear();

  const generatedTasks = [];
  for (const stage of sop.stepsJson) {
    const assignee = userByRole(stage.defaultRoleSlug);
    const managerId = assignee.reportsToId || director.id;
    const dueDate = new Date(Date.now() + stage.dueDaysOffset * 24 * 60 * 60 * 1000);
    const taskCode = `TSK-${year}-${String(seq++).padStart(4, "0")}`;

    const [createdTask] = await db
      .insert(tasks)
      .values({
        institutionId: actor.institutionId,
        taskCode,
        title: `${parsed.data.title} — Stage ${stage.stageOrder}: ${stage.name}`,
        description: stage.description,
        responsibilityId: parsed.data.responsibilityId ?? null,
        workflowInstanceId: wf.id,
        parentProjectType: parsed.data.initiativeCategory,
        parentProjectName: parsed.data.title,
        assignedToId: assignee.id,
        accountableManagerId: managerId,
        category: sop.category,
        priority: "medium",
        status: "assigned",
        startDate: new Date(),
        dueDate,
        checklistJson: stage.checklist.map((label, idx) => ({
          id: `st-${stage.stageOrder}-${idx}`,
          label,
          done: false,
        })),
        expectedDeliverable: stage.expectedDeliverable,
        completionCriteria: `Complete stage deliverables per ${sop.policyCode}`,
        approvalRequired: stage.approvalRequired,
        approvalAuthorityId: stage.approvalRequired ? managerId : null,
        createdById: actor.id,
        isDemo: false,
      })
      .returning();

    generatedTasks.push(createdTask);

    await db.insert(notifications).values({
      institutionId: actor.institutionId,
      userId: assignee.id,
      type: "task_assigned",
      severity: "info",
      title: `New Workflow Task Assigned: ${taskCode}`,
      message: `${actor.fullName} launched SOP "${sop.title}" and assigned "${createdTask.title}" to you.`,
      linkUrl: "/tasks",
      entityType: "task",
      entityId: createdTask.id,
    });
  }

  await recordAudit({
    institutionId: actor.institutionId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: "WORKFLOW_LAUNCHED",
    entityType: "workflow_instance",
    entityId: wf.id,
    summary: `Launched SOP ${sop.policyCode} ("${wf.title}") and generated ${generatedTasks.length} tasks`,
  });

  return NextResponse.json({ workflow: wf, generatedTasks }, { status: 201 });
}
