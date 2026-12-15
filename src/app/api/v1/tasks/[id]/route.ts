import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  tasks,
  taskApprovals,
  taskComments,
  taskSubtasks,
  notifications,
  TASK_PRIORITIES,
  TASK_STATUSES,
} from "@/db";
import { getSessionUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

const patchTaskSchema = z.object({
  title: z.string().min(3).optional(),
  description: z.string().optional(),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  progressPercent: z.number().int().min(0).max(100).optional(),
  completionEvidence: z.string().optional(),
  delayReason: z.string().nullable().optional(),
  dueDate: z.string().optional(),
  checklistJson: z
    .array(z.object({ id: z.string(), label: z.string(), done: z.boolean() }))
    .optional(),
  commentBody: z.string().min(1).optional(),
  newSubtaskTitle: z.string().min(1).optional(),
  toggleSubtaskId: z.string().uuid().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "tasks", "edit");
  if (errorResponse || !actor) return errorResponse!;

  const { id } = await context.params;
  const [existing] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.institutionId, actor.institutionId)))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  const body = await request.json();
  const parsed = patchTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid update" }, { status: 400 });
  }

  // Handle comment addition
  if (parsed.data.commentBody) {
    await db.insert(taskComments).values({
      taskId: existing.id,
      authorId: actor.id,
      body: parsed.data.commentBody,
    });
  }

  // Handle subtask addition
  if (parsed.data.newSubtaskTitle) {
    await db.insert(taskSubtasks).values({
      taskId: existing.id,
      title: parsed.data.newSubtaskTitle,
      assignedToId: existing.assignedToId,
    });
  }

  // Handle subtask toggle
  if (parsed.data.toggleSubtaskId) {
    const [sub] = await db
      .select()
      .from(taskSubtasks)
      .where(and(eq(taskSubtasks.id, parsed.data.toggleSubtaskId), eq(taskSubtasks.taskId, existing.id)))
      .limit(1);
    if (sub) {
      await db
        .update(taskSubtasks)
        .set({ isDone: !sub.isDone })
        .where(eq(taskSubtasks.id, sub.id));
    }
  }

  const nextStatus = parsed.data.status ?? existing.status;
  const nextEvidence = parsed.data.completionEvidence ?? existing.completionEvidence;

  // MANDATORY ACCEPTANCE CRITERION (Section 5 & 37):
  // A task requiring approval MUST NOT be marked completed until deliverables are submitted & approved!
  if (nextStatus === "completed" && existing.approvalRequired) {
    const approvals = await db
      .select()
      .from(taskApprovals)
      .where(and(eq(taskApprovals.taskId, existing.id), eq(taskApprovals.decision, "approved")));

    if (approvals.length === 0) {
      return NextResponse.json(
        {
          error:
            "Approval enforcement: This task requires authorized approval before it can be marked Completed. Please attach completion evidence and submit for review first.",
        },
        { status: 422 }
      );
    }
    if (!nextEvidence || nextEvidence.trim().length < 3) {
      return NextResponse.json(
        { error: "Completion evidence is required before marking this task Completed." },
        { status: 422 }
      );
    }
  }

  // If submitting for review, require completion evidence and notify approver
  if (nextStatus === "submitted_for_review" && existing.status !== "submitted_for_review") {
    if (!nextEvidence || nextEvidence.trim().length < 3) {
      return NextResponse.json(
        { error: "Please provide completion evidence or deliverable reference before submitting for review." },
        { status: 422 }
      );
    }
    const reviewerId = existing.approvalAuthorityId || existing.accountableManagerId;
    await db.insert(notifications).values({
      institutionId: actor.institutionId,
      userId: reviewerId,
      type: "approval_pending",
      severity: "info",
      title: `Approval Required: ${existing.taskCode}`,
      message: `${actor.fullName} submitted "${existing.title}" for your review and approval.`,
      linkUrl: "/tasks",
      entityType: "task",
      entityId: existing.id,
    });
  }

  const updateFields: Record<string, unknown> = {
    updatedAt: new Date(),
  };
  if (parsed.data.title !== undefined) updateFields.title = parsed.data.title;
  if (parsed.data.description !== undefined) updateFields.description = parsed.data.description;
  if (parsed.data.status !== undefined) updateFields.status = parsed.data.status;
  if (parsed.data.priority !== undefined) updateFields.priority = parsed.data.priority;
  if (parsed.data.progressPercent !== undefined) updateFields.progressPercent = parsed.data.progressPercent;
  if (parsed.data.completionEvidence !== undefined) updateFields.completionEvidence = parsed.data.completionEvidence;
  if (parsed.data.delayReason !== undefined) updateFields.delayReason = parsed.data.delayReason;
  if (parsed.data.dueDate !== undefined) updateFields.dueDate = new Date(parsed.data.dueDate);
  if (parsed.data.checklistJson !== undefined) updateFields.checklistJson = parsed.data.checklistJson;
  if (nextStatus === "completed" && !existing.actualCompletedAt) {
    updateFields.actualCompletedAt = new Date();
    updateFields.progressPercent = 100;
  }

  const [updated] = await db
    .update(tasks)
    .set(updateFields)
    .where(eq(tasks.id, existing.id))
    .returning();

  await recordAudit({
    institutionId: actor.institutionId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: "TASK_UPDATED",
    entityType: "task",
    entityId: updated.id,
    summary: `Updated task ${updated.taskCode} (status: ${existing.status} -> ${updated.status})`,
    changes: { previousStatus: existing.status, newStatus: updated.status },
  });

  return NextResponse.json({ task: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "tasks", "delete");
  if (errorResponse || !actor) return errorResponse!;

  const { id } = await context.params;
  const [deleted] = await db
    .delete(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.institutionId, actor.institutionId)))
    .returning();

  if (!deleted) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  await recordAudit({
    institutionId: actor.institutionId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: "TASK_DELETED",
    entityType: "task",
    entityId: deleted.id,
    summary: `Deleted task ${deleted.taskCode}`,
  });

  return NextResponse.json({ ok: true });
}
