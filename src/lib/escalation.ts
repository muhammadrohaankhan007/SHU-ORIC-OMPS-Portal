import { and, eq, notInArray } from "drizzle-orm";
import { db, tasks, escalationRules, notifications, users, roles } from "@/db";

export interface EscalationSummary {
  evaluatedTasks: number;
  remindersSent: number;
  managerEscalations: number;
  directorEscalations: number;
  markedOverdue: number;
}

export async function runEscalationCheck(institutionId: string): Promise<EscalationSummary> {
  const [rule] = await db
    .select()
    .from(escalationRules)
    .where(and(eq(escalationRules.institutionId, institutionId), eq(escalationRules.isDefault, true)))
    .limit(1);

  const daysBefore = rule?.daysBeforeDueNotifyOwner ?? 3;
  const daysManager = rule?.daysOverdueNotifyManager ?? 2;
  const daysDirector = rule?.daysOverdueNotifyDirector ?? 5;

  const activeTasks = await db
    .select()
    .from(tasks)
    .where(
      and(
        eq(tasks.institutionId, institutionId),
        notInArray(tasks.status, ["completed", "cancelled", "approved"])
      )
    );

  // Find Director ORIC for level 3 escalations
  const directorRows = await db
    .select({ id: users.id })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(and(eq(users.institutionId, institutionId), eq(roles.slug, "director_oric")))
    .limit(1);
  const directorId = directorRows[0]?.id;

  const now = Date.now();
  const msPerDay = 24 * 60 * 60 * 1000;

  let remindersSent = 0;
  let managerEscalations = 0;
  let directorEscalations = 0;
  let markedOverdue = 0;

  for (const task of activeTasks) {
    const diffDays = (task.dueDate.getTime() - now) / msPerDay; // negative = overdue

    if (diffDays < 0 && task.status !== "overdue") {
      await db
        .update(tasks)
        .set({ status: "overdue", updatedAt: new Date() })
        .where(eq(tasks.id, task.id));
      markedOverdue++;
    }

    const overdueDays = diffDays < 0 ? Math.abs(diffDays) : 0;

    // Level 3: >= daysDirector overdue -> Notify Director ORIC
    if (overdueDays >= daysDirector && task.escalationLevel < 3 && directorId) {
      await db
        .update(tasks)
        .set({ escalationLevel: 3, updatedAt: new Date() })
        .where(eq(tasks.id, task.id));
      await db.insert(notifications).values({
        institutionId,
        userId: directorId,
        type: "overdue_escalation",
        severity: "critical",
        title: `Director Escalation (+${Math.floor(overdueDays)}d Overdue): ${task.taskCode}`,
        message: `Task "${task.title}" is overdue by ${Math.floor(overdueDays)} days and requires Director ORIC intervention.`,
        linkUrl: "/tasks",
        entityType: "task",
        entityId: task.id,
      });
      directorEscalations++;
      continue;
    }

    // Level 2: >= daysManager overdue -> Notify Accountable Manager
    if (overdueDays >= daysManager && task.escalationLevel < 2) {
      await db
        .update(tasks)
        .set({ escalationLevel: 2, updatedAt: new Date() })
        .where(eq(tasks.id, task.id));
      await db.insert(notifications).values({
        institutionId,
        userId: task.accountableManagerId,
        type: "overdue_escalation",
        severity: "warning",
        title: `Manager Escalation (+${Math.floor(overdueDays)}d Overdue): ${task.taskCode}`,
        message: `Task "${task.title}" has exceeded its deadline by ${Math.floor(overdueDays)} days.`,
        linkUrl: "/tasks",
        entityType: "task",
        entityId: task.id,
      });
      managerEscalations++;
      continue;
    }

    // Level 1: Approaching deadline (<= daysBefore) -> Notify Owner
    if (diffDays >= 0 && diffDays <= daysBefore && task.escalationLevel < 1) {
      await db
        .update(tasks)
        .set({ escalationLevel: 1, updatedAt: new Date() })
        .where(eq(tasks.id, task.id));
      await db.insert(notifications).values({
        institutionId,
        userId: task.assignedToId,
        type: "deadline_approaching",
        severity: "info",
        title: `Deadline Approaching (${Math.ceil(diffDays)}d left): ${task.taskCode}`,
        message: `Task "${task.title}" is due soon. Please upload deliverables and submit for review.`,
        linkUrl: "/tasks",
        entityType: "task",
        entityId: task.id,
      });
      remindersSent++;
    }
  }

  return {
    evaluatedTasks: activeTasks.length,
    remindersSent,
    managerEscalations,
    directorEscalations,
    markedOverdue,
  };
}
