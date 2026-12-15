import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, institutions, escalationRules } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

export async function GET(request: Request) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "dashboard", "view");
  if (errorResponse || !actor) return errorResponse!;

  const [inst] = await db
    .select()
    .from(institutions)
    .where(eq(institutions.id, actor.institutionId))
    .limit(1);

  const rules = await db
    .select()
    .from(escalationRules)
    .where(eq(escalationRules.institutionId, actor.institutionId));

  return NextResponse.json({ institution: inst, escalationRules: rules });
}

const patchSettingsSchema = z.object({
  institution: z
    .object({
      name: z.string().min(2).optional(),
      shortName: z.string().min(2).optional(),
      city: z.string().optional(),
      timezone: z.string().optional(),
      currency: z.string().optional(),
      primaryColor: z.string().optional(),
      accentColor: z.string().optional(),
    })
    .optional(),
  escalationRule: z
    .object({
      id: z.string().uuid(),
      daysBeforeDueNotifyOwner: z.number().int().min(0).max(30),
      notifyOnDueDate: z.boolean(),
      daysOverdueNotifyManager: z.number().int().min(1).max(30),
      daysOverdueNotifyDirector: z.number().int().min(1).max(60),
    })
    .optional(),
});

export async function PATCH(request: Request) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "settings", "configure");
  if (errorResponse || !actor) return errorResponse!;

  const body = await request.json();
  const parsed = patchSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid settings payload" }, { status: 400 });
  }

  if (parsed.data.institution) {
    await db
      .update(institutions)
      .set({ ...parsed.data.institution, updatedAt: new Date() })
      .where(eq(institutions.id, actor.institutionId));
  }

  if (parsed.data.escalationRule) {
    const { id, ...rest } = parsed.data.escalationRule;
    await db
      .update(escalationRules)
      .set({ ...rest, updatedAt: new Date() })
      .where(eq(escalationRules.id, id));
  }

  await recordAudit({
    institutionId: actor.institutionId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: "SETTINGS_UPDATED",
    entityType: "institution",
    entityId: actor.institutionId,
    summary: "Updated institutional settings or escalation thresholds",
    changes: parsed.data,
  });

  return NextResponse.json({ ok: true });
}
