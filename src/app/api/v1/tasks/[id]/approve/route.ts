import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, tasks, taskApprovals, notifications, kpis, kpiRecords } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

const approveSchema = z.object({
  decision: z.enum(["approved", "revision_required", "rejected"]),
  remarks: z.string().default(""),
  markCompleted: z.boolean().default(true),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "tasks", "approve");
  if (errorResponse || !actor) return errorResponse!;

  const { id } = await context.params;
  const [task] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.institutionId, actor.institutionId)))
    .limit(1);

  if (!task) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  // Enforce designated approval authority (Director ORIC / System Admin can also approve)
  const isAuthorizedApprover =
    actor.roleSlug === "director_oric" ||
    actor.roleSlug === "system_admin" ||
    task.approvalAuthorityId === actor.id ||
    task.accountableManagerId === actor.id;

  if (!isAuthorizedApprover) {
    return NextResponse.json(
      { error: "Forbidden: You are not the designated approval authority for this task." },
      { status: 403 }
    );
  }

  const body = await request.json();
  const parsed = approveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid approval payload" }, { status: 400 });
  }

  if (parsed.data.decision === "approved" && (!task.completionEvidence || task.completionEvidence.trim().length < 3)) {
    return NextResponse.json(
      { error: "Cannot approve task without submitted completion evidence." },
      { status: 422 }
    );
  }

  const [approval] = await db
    .insert(taskApprovals)
    .values({
      taskId: task.id,
      reviewerId: actor.id,
      decision: parsed.data.decision,
      remarks: parsed.data.remarks,
    })
    .returning();

  const nextStatus =
    parsed.data.decision === "approved"
      ? parsed.data.markCompleted
        ? "completed"
        : "approved"
      : "revision_required";

  const [updated] = await db
    .update(tasks)
    .set({
      status: nextStatus,
      progressPercent: nextStatus === "completed" ? 100 : task.progressPercent,
      actualCompletedAt: nextStatus === "completed" ? new Date() : task.actualCompletedAt,
      updatedAt: new Date(),
    })
    .where(eq(tasks.id, task.id))
    .returning();

  // If approved & linked to a KPI, record verified KPI contribution (deduplicated by task ID)
  if (parsed.data.decision === "approved" && task.kpiId) {
    const sourceKey = `task:${task.id}`;
    const existingKpiRec = await db
      .select()
      .from(kpiRecords)
      .where(and(eq(kpiRecords.kpiId, task.kpiId), eq(kpiRecords.sourceEntityKey, sourceKey)))
      .limit(1);

    if (existingKpiRec.length === 0) {
      await db.insert(kpiRecords).values({
        kpiId: task.kpiId,
        sourceEntityKey: sourceKey,
        deltaValue: "1",
        notes: `Auto-verified on approval of ${task.taskCode}: ${task.title}`,
        verifiedById: actor.id,
        isDemo: task.isDemo,
      });

      const allRecs = await db
        .select()
        .from(kpiRecords)
        .where(eq(kpiRecords.kpiId, task.kpiId));
      const total = allRecs.reduce((sum, r) => sum + parseFloat(r.deltaValue || "0"), 0);
      await db
        .update(kpis)
        .set({ actualAchievement: String(total), updatedAt: new Date() })
        .where(eq(kpis.id, task.kpiId));
    }
  }

  await db.insert(notifications).values({
    institutionId: actor.institutionId,
    userId: task.assignedToId,
    type: "approval_decision",
    severity: parsed.data.decision === "approved" ? "info" : "warning",
    title: `Task ${parsed.data.decision === "approved" ? "Approved" : "Needs Revision"}: ${task.taskCode}`,
    message: `${actor.fullName} marked "${task.title}" as ${nextStatus.replace("_", " ")}. ${parsed.data.remarks}`,
    linkUrl: "/tasks",
    entityType: "task",
    entityId: task.id,
  });

  await recordAudit({
    institutionId: actor.institutionId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: `TASK_${parsed.data.decision.toUpperCase()}`,
    entityType: "task",
    entityId: task.id,
    summary: `${actor.fullName} ${parsed.data.decision} task ${task.taskCode}`,
    changes: { decision: parsed.data.decision, remarks: parsed.data.remarks },
  });

  return NextResponse.json({ task: updated, approval });
}
