import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, users, roles, rolePermissions, permissions, institutions } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import type { PermissionScope } from "@/db/schema";

const SESSION_COOKIE = "omps_session";
const SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET || "shu-oric-omps-dev-secret-change-in-production-32chars"
);

export interface SessionPermission {
  module: string;
  action: string;
  scope: PermissionScope;
}

export interface SessionUser {
  id: string;
  institutionId: string;
  institutionName: string;
  institutionCode: string;
  timezone: string;
  currency: string;
  primaryColor: string;
  accentColor: string;
  departmentId: string | null;
  roleId: string;
  roleSlug: string;
  roleName: string;
  isExternal: boolean;
  hierarchyLevel: number;
  reportsToId: string | null;
  employeeId: string | null;
  fullName: string;
  email: string;
  designation: string;
  isDemo: boolean;
  permissions: SessionPermission[];
}

export async function createSessionToken(userId: string): Promise<string> {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(SECRET);
}

export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function loadSessionUserById(userId: string): Promise<SessionUser | null> {
  await ensureDatabaseReady();

  const rows = await db
    .select({
      user: users,
      role: roles,
      institution: institutions,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .innerJoin(institutions, eq(users.institutionId, institutions.id))
    .where(eq(users.id, userId))
    .limit(1);

  if (rows.length === 0 || !rows[0].user.isActive) {
    return null;
  }

  const { user, role, institution } = rows[0];

  const permRows = await db
    .select({
      module: permissions.module,
      action: permissions.action,
      scope: rolePermissions.scope,
    })
    .from(rolePermissions)
    .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    .where(eq(rolePermissions.roleId, role.id));

  return {
    id: user.id,
    institutionId: institution.id,
    institutionName: institution.name,
    institutionCode: institution.code,
    timezone: institution.timezone,
    currency: institution.currency,
    primaryColor: institution.primaryColor,
    accentColor: institution.accentColor,
    departmentId: user.departmentId,
    roleId: role.id,
    roleSlug: role.slug,
    roleName: role.name,
    isExternal: role.isExternal,
    hierarchyLevel: role.hierarchyLevel,
    reportsToId: user.reportsToId,
    employeeId: user.employeeId,
    fullName: user.fullName,
    email: user.email,
    designation: user.designation,
    isDemo: user.isDemo,
    permissions: permRows,
  };
}

export async function getSessionUser(request?: Request): Promise<SessionUser | null> {
  try {
    let token: string | undefined;

    if (request) {
      const authHeader = request.headers.get("authorization");
      if (authHeader?.startsWith("Bearer ")) {
        token = authHeader.slice(7);
      }
    }

    if (!token) {
      const cookieStore = await cookies();
      token = cookieStore.get(SESSION_COOKIE)?.value;
    }

    if (!token) return null;

    const { payload } = await jwtVerify(token, SECRET);
    if (!payload.sub) return null;

    return await loadSessionUserById(payload.sub);
  } catch {
    return null;
  }
}
