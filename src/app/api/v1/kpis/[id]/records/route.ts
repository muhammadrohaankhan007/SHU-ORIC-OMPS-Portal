import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, kpis, kpiRecords } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

const recordSchema = z.object({
  sourceEntityKey: z.string().min(3),
  deltaValue: z.number().positive(),
  notes: z.string().min(3),
  evidenceDocumentId: z.string().uuid().nullable().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "kpis", "edit");
  if (errorResponse || !actor) return errorResponse!;

  const { id: kpiId } = await context.params;
  const [kpi] = await db
    .select()
    .from(kpis)
    .where(and(eq(kpis.id, kpiId), eq(kpis.institutionId, actor.institutionId)))
    .limit(1);

  if (!kpi) {
    return NextResponse.json({ error: "KPI not found" }, { status: 404 });
  }

  const body = await request.json();
  const parsed = recordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid KPI record" }, { status: 400 });
  }

  // Prevent duplicate counting of the same project, grant, patent, or startup (Section 28)
  const existing = await db
    .select()
    .from(kpiRecords)
    .where(
      and(
        eq(kpiRecords.kpiId, kpi.id),
        eq(kpiRecords.sourceEntityKey, parsed.data.sourceEntityKey.trim())
      )
    )
    .limit(1);

  if (existing.length > 0) {
    return NextResponse.json(
      {
        error: `Duplicate counting prevented: source entity "${parsed.data.sourceEntityKey}" has already been counted for KPI ${kpi.code}.`,
      },
      { status: 409 }
    );
  }

  const [created] = await db
    .insert(kpiRecords)
    .values({
      kpiId: kpi.id,
      sourceEntityKey: parsed.data.sourceEntityKey.trim(),
      deltaValue: String(parsed.data.deltaValue),
      notes: parsed.data.notes,
      evidenceDocumentId: parsed.data.evidenceDocumentId ?? null,
      verifiedById: actor.id,
      isDemo: false,
    })
    .returning();

  // Recalculate total verified achievement from records
  const allRecs = await db.select().from(kpiRecords).where(eq(kpiRecords.kpiId, kpi.id));
  const total = allRecs.reduce((sum, r) => sum + parseFloat(r.deltaValue || "0"), 0);

  const [updatedKpi] = await db
    .update(kpis)
    .set({ actualAchievement: String(total), updatedAt: new Date() })
    .where(eq(kpis.id, kpi.id))
    .returning();

  await recordAudit({
    institutionId: actor.institutionId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: "KPI_RECORD_VERIFIED",
    entityType: "kpi",
    entityId: kpi.id,
    summary: `Recorded +${parsed.data.deltaValue} (${parsed.data.sourceEntityKey}) for ${kpi.code}; total=${total}`,
  });

  return NextResponse.json({ record: created, kpi: updatedKpi }, { status: 201 });
}
