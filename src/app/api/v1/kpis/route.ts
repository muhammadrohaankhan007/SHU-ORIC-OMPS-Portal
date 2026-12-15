import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, kpis, kpiRecords, users, responsibilities } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

const createKpiSchema = z.object({
  title: z.string().min(3),
  responsibleUserId: z.string().uuid(),
  responsibilityId: z.string().uuid().nullable().optional(),
  measurementDefinition: z.string().min(5),
  annualTarget: z.number().min(0),
  quarterlyTarget: z.number().min(0),
  unit: z.string().default("count"),
  evidenceSource: z.string().default(""),
  weightPercent: z.number().min(0).max(100).default(10),
  reportingFrequency: z.string().default("Quarterly"),
  reviewingAuthorityId: z.string().uuid().nullable().optional(),
  fiscalYear: z.string().default("2026-27"),
});

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  const { errorResponse, scope } = requirePermission(user, "kpis", "view");
  if (errorResponse || !user) return errorResponse!;

  const [allKpis, allRecords, allUsers, allResps] = await Promise.all([
    db
      .select()
      .from(kpis)
      .where(eq(kpis.institutionId, user.institutionId))
      .orderBy(desc(kpis.createdAt)),
    db.select().from(kpiRecords).orderBy(desc(kpiRecords.verifiedAt)),
    db
      .select({ id: users.id, fullName: users.fullName, designation: users.designation, reportsToId: users.reportsToId })
      .from(users)
      .where(eq(users.institutionId, user.institutionId)),
    db
      .select({ id: responsibilities.id, code: responsibilities.code, title: responsibilities.title })
      .from(responsibilities)
      .where(eq(responsibilities.institutionId, user.institutionId)),
  ]);

  const userMap = Object.fromEntries(allUsers.map((u) => [u.id, u]));
  const respMap = Object.fromEntries(allResps.map((r) => [r.id, r]));

  let filtered = allKpis;
  if (scope === "own") {
    filtered = filtered.filter((k) => k.responsibleUserId === user.id);
  } else if (scope === "department") {
    const reports = allUsers.filter((u) => u.reportsToId === user.id).map((u) => u.id);
    filtered = filtered.filter(
      (k) =>
        k.responsibleUserId === user.id ||
        k.reviewingAuthorityId === user.id ||
        reports.includes(k.responsibleUserId)
    );
  }

  const enriched = filtered.map((k) => {
    const target = parseFloat(k.annualTarget || "0");
    const actual = parseFloat(k.actualAchievement || "0");
    const percent = target > 0 ? Math.min(100, Math.round((actual / target) * 100)) : 0;
    return {
      ...k,
      progressPercent: percent,
      responsibleUser: userMap[k.responsibleUserId] ?? null,
      reviewingAuthority: k.reviewingAuthorityId ? userMap[k.reviewingAuthorityId] ?? null : null,
      responsibility: k.responsibilityId ? respMap[k.responsibilityId] ?? null : null,
      records: allRecords.filter((r) => r.kpiId === k.id),
    };
  });

  return NextResponse.json({ kpis: enriched });
}

export async function POST(request: Request) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "kpis", "create");
  if (errorResponse || !actor) return errorResponse!;

  const body = await request.json();
  const parsed = createKpiSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid KPI payload" }, { status: 400 });
  }

  const existing = await db
    .select({ id: kpis.id })
    .from(kpis)
    .where(eq(kpis.institutionId, actor.institutionId));
  const code = `KPI-${String(existing.length + 1).padStart(4, "0")}`;

  const [created] = await db
    .insert(kpis)
    .values({
      institutionId: actor.institutionId,
      code,
      title: parsed.data.title,
      responsibleUserId: parsed.data.responsibleUserId,
      responsibilityId: parsed.data.responsibilityId ?? null,
      measurementDefinition: parsed.data.measurementDefinition,
      annualTarget: String(parsed.data.annualTarget),
      quarterlyTarget: String(parsed.data.quarterlyTarget),
      unit: parsed.data.unit,
      evidenceSource: parsed.data.evidenceSource,
      weightPercent: String(parsed.data.weightPercent),
      reportingFrequency: parsed.data.reportingFrequency,
      reviewingAuthorityId: parsed.data.reviewingAuthorityId ?? actor.id,
      approvalStatus:
        actor.roleSlug === "director_oric" || actor.roleSlug === "system_admin"
          ? "approved"
          : "pending_approval",
      fiscalYear: parsed.data.fiscalYear,
      isDemo: false,
    })
    .returning();

  await recordAudit({
    institutionId: actor.institutionId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: "KPI_CREATED",
    entityType: "kpi",
    entityId: created.id,
    summary: `Created KPI ${created.code}: ${created.title} (Annual target: ${created.annualTarget})`,
  });

  return NextResponse.json({ kpi: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "kpis", "edit");
  if (errorResponse || !actor) return errorResponse!;

  const body = await request.json();
  const { id, annualTarget, quarterlyTarget, weightPercent, approvalStatus, title, measurementDefinition } =
    body as {
      id?: string;
      annualTarget?: number;
      quarterlyTarget?: number;
      weightPercent?: number;
      approvalStatus?: string;
      title?: string;
      measurementDefinition?: string;
    };

  if (!id) {
    return NextResponse.json({ error: "KPI id is required" }, { status: 400 });
  }

  // Only approvers can set approvalStatus to approved
  if (approvalStatus === "approved") {
    const approveCheck = requirePermission(actor, "kpis", "approve");
    if (approveCheck.errorResponse) return approveCheck.errorResponse;
  }

  const updateData: Record<string, unknown> = { updatedAt: new Date() };
  if (annualTarget !== undefined) updateData.annualTarget = String(annualTarget);
  if (quarterlyTarget !== undefined) updateData.quarterlyTarget = String(quarterlyTarget);
  if (weightPercent !== undefined) updateData.weightPercent = String(weightPercent);
  if (approvalStatus !== undefined) updateData.approvalStatus = approvalStatus;
  if (title !== undefined) updateData.title = title;
  if (measurementDefinition !== undefined) updateData.measurementDefinition = measurementDefinition;

  const [updated] = await db
    .update(kpis)
    .set(updateData)
    .where(and(eq(kpis.id, id), eq(kpis.institutionId, actor.institutionId)))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "KPI not found" }, { status: 404 });
  }

  await recordAudit({
    institutionId: actor.institutionId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: "KPI_UPDATED",
    entityType: "kpi",
    entityId: updated.id,
    summary: `Updated KPI ${updated.code} (target=${updated.annualTarget}, status=${updated.approvalStatus})`,
  });

  return NextResponse.json({ kpi: updated });
}
