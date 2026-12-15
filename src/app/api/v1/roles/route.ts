import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, roles, permissions, rolePermissions } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

export async function GET(request: Request) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "users", "view");
  if (errorResponse || !actor) return errorResponse!;

  const [roleRows, permRows, rpRows] = await Promise.all([
    db.select().from(roles).where(eq(roles.institutionId, actor.institutionId)),
    db.select().from(permissions),
    db.select().from(rolePermissions),
  ]);

  const roleList = roleRows
    .sort((a, b) => a.hierarchyLevel - b.hierarchyLevel)
    .map((r) => ({
      ...r,
      permissions: rpRows
        .filter((rp) => rp.roleId === r.id)
        .map((rp) => {
          const p = permRows.find((x) => x.id === rp.permissionId);
          return p ? { permissionId: p.id, module: p.module, action: p.action, scope: rp.scope } : null;
        })
        .filter(Boolean),
    }));

  return NextResponse.json({ roles: roleList, allPermissions: permRows });
}

const updatePermsSchema = z.object({
  roleId: z.string().uuid(),
  grants: z.array(
    z.object({
      permissionId: z.string().uuid(),
      scope: z.enum(["all", "department", "own", "shared"]),
    })
  ),
});

export async function PATCH(request: Request) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "settings", "configure");
  if (errorResponse || !actor) return errorResponse!;

  const body = await request.json();
  const parsed = updatePermsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid permission matrix payload" }, { status: 400 });
  }

  await db.delete(rolePermissions).where(eq(rolePermissions.roleId, parsed.data.roleId));
  if (parsed.data.grants.length > 0) {
    await db.insert(rolePermissions).values(
      parsed.data.grants.map((g) => ({
        roleId: parsed.data.roleId,
        permissionId: g.permissionId,
        scope: g.scope,
      }))
    );
  }

  await recordAudit({
    institutionId: actor.institutionId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: "ROLE_PERMISSIONS_UPDATED",
    entityType: "role",
    entityId: parsed.data.roleId,
    summary: `Updated role permission matrix (${parsed.data.grants.length} grants)`,
  });

  return NextResponse.json({ ok: true });
}
