import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, responsibilities, users, sopTemplates, tasks, kpis } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

const createRespSchema = z.object({
  title: z.string().min(3),
  description: z.string().min(5),
  functionalCategory: z.string().min(2),
  moduleKey: z.string().min(2),
  responsibleUserId: z.string().uuid(),
  accountableUserId: z.string().uuid(),
  supportingUserIds: z.array(z.string().uuid()).default([]),
  sopId: z.string().uuid().nullable().optional(),
  requiredInputs: z.string().default(""),
  workflowStages: z.array(z.string()).default([]),
  expectedDeliverables: z.string().default(""),
  performanceIndicators: z.string().default(""),
  targetCompletionDays: z.number().int().min(1).default(14),
  approvalRequired: z.boolean().default(true),
  approvalAuthorityId: z.string().uuid().nullable().optional(),
  reportingFrequency: z.string().default("Monthly"),
  completionEvidence: z.string().default(""),
});

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  const { errorResponse, scope } = requirePermission(user, "responsibilities", "view");
  if (errorResponse || !user) return errorResponse!;

  const [rows, allUsers, allSops, allTasks, allKpis] = await Promise.all([
    db
      .select()
      .from(responsibilities)
      .where(eq(responsibilities.institutionId, user.institutionId))
      .orderBy(desc(responsibilities.createdAt)),
    db
      .select({ id: users.id, fullName: users.fullName, designation: users.designation })
      .from(users)
      .where(eq(users.institutionId, user.institutionId)),
    db
      .select({ id: sopTemplates.id, policyCode: sopTemplates.policyCode, title: sopTemplates.title })
      .from(sopTemplates)
      .where(eq(sopTemplates.institutionId, user.institutionId)),
    db.select().from(tasks).where(eq(tasks.institutionId, user.institutionId)),
    db.select().from(kpis).where(eq(kpis.institutionId, user.institutionId)),
  ]);

  const userMap = Object.fromEntries(allUsers.map((u) => [u.id, u]));
  const sopMap = Object.fromEntries(allSops.map((s) => [s.id, s]));

  const filtered =
    scope === "own"
      ? rows.filter(
          (r) =>
            r.responsibleUserId === user.id ||
            r.accountableUserId === user.id ||
            r.supportingUserIds.includes(user.id)
        )
      : rows;

  const enriched = filtered.map((r) => ({
    ...r,
    responsibleUser: userMap[r.responsibleUserId] ?? null,
    accountableUser: userMap[r.accountableUserId] ?? null,
    approvalAuthority: r.approvalAuthorityId ? userMap[r.approvalAuthorityId] ?? null : null,
    sop: r.sopId ? sopMap[r.sopId] ?? null : null,
    linkedTasksCount: allTasks.filter((t) => t.responsibilityId === r.id).length,
    linkedKpisCount: allKpis.filter((k) => k.responsibilityId === r.id).length,
  }));

  return NextResponse.json({ responsibilities: enriched });
}

export async function POST(request: Request) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "responsibilities", "create");
  if (errorResponse || !actor) return errorResponse!;

  const body = await request.json();
  const parsed = createRespSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
  }

  const existing = await db
    .select({ id: responsibilities.id })
    .from(responsibilities)
    .where(eq(responsibilities.institutionId, actor.institutionId));
  const code = `RESP-${String(existing.length + 1).padStart(4, "0")}`;

  const [created] = await db
    .insert(responsibilities)
    .values({
      institutionId: actor.institutionId,
      code,
      ...parsed.data,
      sopId: parsed.data.sopId ?? null,
      approvalAuthorityId: parsed.data.approvalAuthorityId ?? parsed.data.accountableUserId,
      isDemo: false,
    })
    .returning();

  await recordAudit({
    institutionId: actor.institutionId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: "RESPONSIBILITY_CREATED",
    entityType: "responsibility",
    entityId: created.id,
    summary: `Registered responsibility ${created.code}: ${created.title}`,
  });

  return NextResponse.json({ responsibility: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "responsibilities", "edit");
  if (errorResponse || !actor) return errorResponse!;

  const body = await request.json();
  const { id, ...rest } = body as { id?: string; [k: string]: unknown };
  if (!id) {
    return NextResponse.json({ error: "Responsibility id required" }, { status: 400 });
  }

  const [updated] = await db
    .update(responsibilities)
    .set({ ...rest, updatedAt: new Date() })
    .where(and(eq(responsibilities.id, id), eq(responsibilities.institutionId, actor.institutionId)))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Responsibility not found" }, { status: 404 });
  }

  await recordAudit({
    institutionId: actor.institutionId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: "RESPONSIBILITY_UPDATED",
    entityType: "responsibility",
    entityId: updated.id,
    summary: `Updated responsibility ${updated.code}`,
  });

  return NextResponse.json({ responsibility: updated });
}
