import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, users, roles, departments } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

const createUserSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8),
  roleId: z.string().uuid(),
  departmentId: z.string().uuid().nullable().optional(),
  reportsToId: z.string().uuid().nullable().optional(),
  employeeId: z.string().optional(),
  designation: z.string().default(""),
  phone: z.string().optional(),
});

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  const { errorResponse } = requirePermission(user, "users", "view");
  if (errorResponse || !user) return errorResponse!;

  const rows = await db
    .select({
      id: users.id,
      employeeId: users.employeeId,
      fullName: users.fullName,
      email: users.email,
      designation: users.designation,
      phone: users.phone,
      isActive: users.isActive,
      mfaEnabled: users.mfaEnabled,
      reportsToId: users.reportsToId,
      departmentId: users.departmentId,
      roleId: users.roleId,
      roleSlug: roles.slug,
      roleName: roles.name,
      isExternal: roles.isExternal,
      isDemo: users.isDemo,
      lastLoginAt: users.lastLoginAt,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(eq(users.institutionId, user.institutionId));

  const deptRows = await db
    .select()
    .from(departments)
    .where(eq(departments.institutionId, user.institutionId));

  return NextResponse.json({ users: rows, departments: deptRows });
}

export async function POST(request: Request) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "users", "create");
  if (errorResponse || !actor) return errorResponse!;

  const body = await request.json();
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing.length > 0) {
    return NextResponse.json({ error: "A user with this email already exists" }, { status: 409 });
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const [created] = await db
    .insert(users)
    .values({
      institutionId: actor.institutionId,
      fullName: parsed.data.fullName,
      email,
      passwordHash,
      roleId: parsed.data.roleId,
      departmentId: parsed.data.departmentId ?? null,
      reportsToId: parsed.data.reportsToId ?? null,
      employeeId: parsed.data.employeeId ?? null,
      designation: parsed.data.designation,
      phone: parsed.data.phone ?? null,
      isDemo: false,
    })
    .returning();

  await recordAudit({
    institutionId: actor.institutionId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: "USER_CREATED",
    entityType: "user",
    entityId: created.id,
    summary: `Created user ${created.fullName} (${created.email})`,
  });

  return NextResponse.json({ user: { ...created, passwordHash: undefined } }, { status: 201 });
}
