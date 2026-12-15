import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import {
  db,
  tasks,
  responsibilities,
  kpis,
  users,
  roles,
  workflowInstances,
  auditLogs,
  documents,
} from "@/db";
import { getSessionUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  const { errorResponse, scope } = requirePermission(user, "dashboard", "view");
  if (errorResponse || !user) return errorResponse!;

  const url = new URL(request.url);
  const hideDemo = url.searchParams.get("hideDemo") === "true";

  const [allTasks, allResps, allKpis, allUsers, allWorkflows, recentAudit, allDocs] =
    await Promise.all([
      db.select().from(tasks).where(eq(tasks.institutionId, user.institutionId)),
      db.select().from(responsibilities).where(eq(responsibilities.institutionId, user.institutionId)),
      db.select().from(kpis).where(eq(kpis.institutionId, user.institutionId)),
      db
        .select({
          id: users.id,
          fullName: users.fullName,
          email: users.email,
          designation: users.designation,
          roleSlug: roles.slug,
          roleName: roles.name,
          isExternal: roles.isExternal,
          reportsToId: users.reportsToId,
        })
        .from(users)
        .innerJoin(roles, eq(users.roleId, roles.id))
        .where(eq(users.institutionId, user.institutionId)),
      db.select().from(workflowInstances).where(eq(workflowInstances.institutionId, user.institutionId)),
      db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.institutionId, user.institutionId))
        .orderBy(desc(auditLogs.createdAt))
        .limit(12),
      db.select().from(documents).where(eq(documents.institutionId, user.institutionId)),
    ]);

  const filterDemo = <T extends { isDemo: boolean }>(list: T[]) =>
    hideDemo ? list.filter((x) => !x.isDemo) : list;

  // Scope tasks according to role
  let scopedTasks = filterDemo(allTasks);
  if (scope === "own" || user.isExternal) {
    scopedTasks = scopedTasks.filter(
      (t) => t.assignedToId === user.id || t.supportingUserIds.includes(user.id)
    );
  } else if (scope === "department") {
    const directReports = allUsers
      .filter((u) => u.reportsToId === user.id)
      .map((u) => u.id);
    scopedTasks = scopedTasks.filter(
      (t) =>
        t.assignedToId === user.id ||
        t.accountableManagerId === user.id ||
        directReports.includes(t.assignedToId)
    );
  }

  const scopedResps = filterDemo(allResps);
  const scopedKpis = filterDemo(allKpis);
  const scopedWorkflows = filterDemo(allWorkflows);
  const scopedDocs = filterDemo(allDocs);

  const userMap = Object.fromEntries(allUsers.map((u) => [u.id, u]));

  const statusCounts: Record<string, number> = {};
  for (const t of scopedTasks) {
    statusCounts[t.status] = (statusCounts[t.status] || 0) + 1;
  }

  const overdueTasks = scopedTasks
    .filter((t) => t.status === "overdue" || (t.dueDate.getTime() < Date.now() && !["completed", "cancelled", "approved"].includes(t.status)))
    .map((t) => ({
      id: t.id,
      taskCode: t.taskCode,
      title: t.title,
      dueDate: t.dueDate,
      priority: t.priority,
      status: t.status,
      escalationLevel: t.escalationLevel,
      assigneeName: userMap[t.assignedToId]?.fullName ?? "Unassigned",
      isDemo: t.isDemo,
    }));

  const pendingApprovals = scopedTasks
    .filter(
      (t) =>
        t.status === "submitted_for_review" &&
        (scope === "all" || t.approvalAuthorityId === user.id || t.accountableManagerId === user.id)
    )
    .map((t) => ({
      id: t.id,
      taskCode: t.taskCode,
      title: t.title,
      dueDate: t.dueDate,
      assigneeName: userMap[t.assignedToId]?.fullName ?? "Unknown",
      expectedDeliverable: t.expectedDeliverable,
      isDemo: t.isDemo,
    }));

  // Core ORIC staff portfolio breakdown (for Director / Managers)
  const coreStaffSlugs = ["director_oric", "manager_bic", "manager_research_admin", "research_officer"];
  const staffSummary = allUsers
    .filter((u) => coreStaffSlugs.includes(u.roleSlug))
    .map((staff) => {
      const staffTasks = filterDemo(allTasks).filter((t) => t.assignedToId === staff.id);
      const staffResps = scopedResps.filter((r) => r.responsibleUserId === staff.id);
      const staffKpis = scopedKpis.filter((k) => k.responsibleUserId === staff.id);
      const completed = staffTasks.filter((t) => t.status === "completed" || t.status === "approved").length;
      const overdue = staffTasks.filter((t) => t.status === "overdue").length;
      return {
        id: staff.id,
        fullName: staff.fullName,
        designation: staff.designation,
        roleSlug: staff.roleSlug,
        responsibilitiesCount: staffResps.length,
        totalTasks: staffTasks.length,
        completedTasks: completed,
        overdueTasks: overdue,
        kpisCount: staffKpis.length,
      };
    });

  // KPI Aggregate (Strictly from verified database records)
  const totalKpis = scopedKpis.length;
  const approvedKpis = scopedKpis.filter((k) => k.approvalStatus === "approved").length;
  const avgKpiProgress =
    totalKpis > 0
      ? Math.round(
          scopedKpis.reduce((acc, k) => {
            const target = parseFloat(k.annualTarget || "0");
            const actual = parseFloat(k.actualAchievement || "0");
            return acc + (target > 0 ? Math.min(100, (actual / target) * 100) : 0);
          }, 0) / totalKpis
        )
      : 0;

  return NextResponse.json({
    roleSlug: user.roleSlug,
    roleName: user.roleName,
    scope,
    summary: {
      totalTasks: scopedTasks.length,
      completedTasks: scopedTasks.filter((t) => t.status === "completed").length,
      inProgressTasks: scopedTasks.filter((t) => t.status === "in_progress").length,
      overdueCount: overdueTasks.length,
      pendingApprovalsCount: pendingApprovals.length,
      responsibilitiesCount: scopedResps.length,
      activeWorkflowsCount: scopedWorkflows.filter((w) => w.status === "active").length,
      documentsCount: scopedDocs.length,
      totalKpis,
      approvedKpis,
      avgKpiProgress,
      demoRecordsIncluded: !hideDemo,
    },
    statusCounts,
    overdueTasks,
    pendingApprovals,
    staffSummary,
    recentAudit,
  });
}
