import { describe, it, expect, beforeAll } from "vitest";
import { eq, and } from "drizzle-orm";

// Use in-memory PGlite for isolated deterministic test runs
process.env.PGLITE_DATA_DIR = "memory://";
delete process.env.DATABASE_URL;

import {
  db,
  institutions,
  roles,
  users,
  responsibilities,
  sopTemplates,
  tasks,
  documents,
  kpis,
  kpiRecords,
  notifications,
} from "@/db";
import { seedDatabase } from "@/db/seed";
import { loadSessionUserById } from "@/lib/auth";
import { canAccessDocument, hasPermission } from "@/lib/rbac";
import { runEscalationCheck } from "@/lib/escalation";

describe("SHU ORIC OMPS — Phase 1 Critical Workflows & Security", () => {
  let shuId: string;
  let directorId: string;
  let managerRaId: string;
  let roId: string;
  let externalId: string;

  beforeAll(async () => {
    await seedDatabase();
    const [shu] = await db.select().from(institutions).where(eq(institutions.code, "SHU"));
    shuId = shu.id;

    const allUsers = await db.select().from(users).where(eq(users.institutionId, shuId));
    directorId = allUsers.find((u) => u.email === "azhar.rizvi@shu.edu.pk")!.id;
    managerRaId = allUsers.find((u) => u.email === "sadaf.rizvi@shu.edu.pk")!.id;
    roId = allUsers.find((u) => u.email === "huriam.naeem@shu.edu.pk")!.id;
    externalId = allUsers.find((u) => u.email === "partner.demo@example-industry.pk")!.id;
  });

  it("seeds SHU institution, 14 roles, 4 named ORIC staff, SOPs, responsibilities, KPIs, and clearly labelled DEMO records", async () => {
    const [roleRows, respRows, sopRows, kpiRows, taskRows] = await Promise.all([
      db.select().from(roles).where(eq(roles.institutionId, shuId)),
      db.select().from(responsibilities).where(eq(responsibilities.institutionId, shuId)),
      db.select().from(sopTemplates).where(eq(sopTemplates.institutionId, shuId)),
      db.select().from(kpis).where(eq(kpis.institutionId, shuId)),
      db.select().from(tasks).where(eq(tasks.institutionId, shuId)),
    ]);

    expect(roleRows.length).toBe(14);
    expect(respRows.length).toBeGreaterThanOrEqual(10);
    expect(sopRows.length).toBeGreaterThanOrEqual(5);
    expect(kpiRows.length).toBeGreaterThanOrEqual(16);
    expect(taskRows.length).toBeGreaterThanOrEqual(10);
    expect(taskRows.every((t) => t.isDemo === true)).toBe(true);
  });

  it("enforces server-side RBAC and blocks unauthorized users from confidential IP documents", async () => {
    const directorSession = (await loadSessionUserById(directorId))!;
    const managerRaSession = (await loadSessionUserById(managerRaId))!;
    const roSession = (await loadSessionUserById(roId))!;
    const externalSession = (await loadSessionUserById(externalId))!;

    expect(hasPermission(directorSession, "settings", "configure").allowed).toBe(true);
    expect(hasPermission(roSession, "settings", "configure").allowed).toBe(false);
    expect(hasPermission(roSession, "tasks", "approve").allowed).toBe(false);
    expect(hasPermission(externalSession, "responsibilities", "view").allowed).toBe(false);

    const [confDoc] = await db
      .select()
      .from(documents)
      .where(and(eq(documents.institutionId, shuId), eq(documents.docCode, "DOC-2026-0002")));

    expect(confDoc.classification).toBe("confidential");
    expect(canAccessDocument(directorSession, confDoc)).toBe(true);
    expect(canAccessDocument(managerRaSession, confDoc)).toBe(true);
    expect(canAccessDocument(roSession, confDoc)).toBe(false);
    expect(canAccessDocument(externalSession, confDoc)).toBe(false);
  });

  it("prevents duplicate KPI counting via unique (kpi_id, source_entity_key) constraint", async () => {
    const [kpi] = await db
      .select()
      .from(kpis)
      .where(and(eq(kpis.institutionId, shuId), eq(kpis.code, "KPI-RA-02")));

    await db.insert(kpiRecords).values({
      kpiId: kpi.id,
      sourceEntityKey: "GRANT-2026-UNIQ-01",
      deltaValue: "1",
      notes: "First verified submission",
      verifiedById: managerRaId,
      isDemo: false,
    });

    await expect(
      db.insert(kpiRecords).values({
        kpiId: kpi.id,
        sourceEntityKey: "GRANT-2026-UNIQ-01",
        deltaValue: "1",
        notes: "Attempted duplicate count",
        verifiedById: managerRaId,
        isDemo: false,
      })
    ).rejects.toThrow();
  });

  it("evaluates escalation rules on overdue tasks and dispatches notifications", async () => {
    const [overdueTask] = await db
      .insert(tasks)
      .values({
        institutionId: shuId,
        taskCode: "TSK-TEST-OVERDUE",
        title: "Test Overdue Task for Escalation",
        assignedToId: roId,
        accountableManagerId: managerRaId,
        dueDate: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000), // 6 days overdue
        status: "in_progress",
        escalationLevel: 0,
        approvalRequired: true,
        isDemo: false,
      })
      .returning();

    const summary = await runEscalationCheck(shuId);
    expect(summary.markedOverdue).toBeGreaterThanOrEqual(1);
    expect(summary.directorEscalations).toBeGreaterThanOrEqual(1);

    const [updatedTask] = await db.select().from(tasks).where(eq(tasks.id, overdueTask.id));
    expect(updatedTask.status).toBe("overdue");
    expect(updatedTask.escalationLevel).toBe(3);

    const directorNotifs = await db
      .select()
      .from(notifications)
      .where(and(eq(notifications.userId, directorId), eq(notifications.entityId, overdueTask.id)));
    expect(directorNotifs.length).toBe(1);
  });
});
