import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";
import { runEscalationCheck } from "@/lib/escalation";
import { recordAudit } from "@/lib/audit";

export async function POST(request: Request) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "tasks", "edit");
  if (errorResponse || !actor) return errorResponse!;

  const summary = await runEscalationCheck(actor.institutionId);

  await recordAudit({
    institutionId: actor.institutionId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: "ESCALATION_CHECK_RUN",
    entityType: "escalation",
    summary: `Evaluated ${summary.evaluatedTasks} tasks: ${summary.markedOverdue} marked overdue, ${summary.remindersSent} reminders, ${summary.managerEscalations} manager escalations, ${summary.directorEscalations} director escalations.`,
    changes: summary as unknown as Record<string, unknown>,
  });

  return NextResponse.json({ summary });
}
