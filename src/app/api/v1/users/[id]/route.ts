import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, users } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

const updateUserSchema = z.object({
  fullName: z.string().min(2).optional(),
  designation: z.string().optional(),
  roleId: z.string().uuid().optional(),
  departmentId: z.string().uuid().nullable().optional(),
  reportsToId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().optional(),
  mfaEnabled: z.boolean().optional(),
  phone: z.string().nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "users", "edit");
  if (errorResponse || !actor) return errorResponse!;

  const { id } = await context.params;
  const body = await request.json();
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }

  const [updated] = await db
    .update(users)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(and(eq(users.id, id), eq(users.institutionId, actor.institutionId)))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  await recordAudit({
    institutionId: actor.institutionId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: "USER_UPDATED",
    entityType: "user",
    entityId: updated.id,
    summary: `Updated user profile/permissions for ${updated.fullName}`,
    changes: parsed.data,
  });

  return NextResponse.json({ user: { ...updated, passwordHash: undefined } });
}
