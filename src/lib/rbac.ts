import { NextResponse } from "next/server";
import type { SessionUser } from "./auth";
import type { DocClassification, PermissionScope } from "@/db/schema";

export function hasPermission(
  user: SessionUser,
  module: string,
  action: string
): { allowed: boolean; scope: PermissionScope | null } {
  if (user.roleSlug === "system_admin" || user.roleSlug === "director_oric") {
    return { allowed: true, scope: "all" };
  }
  const match = user.permissions.find(
    (p) => p.module === module && p.action === action
  );
  if (!match) {
    return { allowed: false, scope: null };
  }
  return { allowed: true, scope: match.scope };
}

export function requireAuth(user: SessionUser | null): NextResponse | null {
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  return null;
}

export function requirePermission(
  user: SessionUser | null,
  module: string,
  action: string
): { errorResponse: NextResponse | null; scope: PermissionScope } {
  if (!user) {
    return {
      errorResponse: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
      scope: "own",
    };
  }
  const check = hasPermission(user, module, action);
  if (!check.allowed || !check.scope) {
    return {
      errorResponse: NextResponse.json(
        { error: `Forbidden: requires ${module}:${action} permission` },
        { status: 403 }
      ),
      scope: "own",
    };
  }
  return { errorResponse: null, scope: check.scope };
}

export function canAccessDocument(
  user: SessionUser,
  doc: {
    classification: DocClassification;
    uploadedById: string;
    allowedUserIds: string[];
  }
): boolean {
  if (user.roleSlug === "system_admin" || user.roleSlug === "director_oric") {
    return true;
  }

  // External users ONLY see documents explicitly shared with them
  if (user.isExternal) {
    return doc.allowedUserIds.includes(user.id);
  }

  if (doc.classification === "public" || doc.classification === "internal") {
    return true;
  }

  // Confidential & restricted documents require explicit permission + (uploader OR allowlist OR all-scope)
  const confCheck = hasPermission(user, "documents", "view_confidential");
  if (!confCheck.allowed) {
    return false;
  }

  if (doc.classification === "restricted") {
    return doc.uploadedById === user.id || doc.allowedUserIds.includes(user.id);
  }

  // Confidential
  return (
    confCheck.scope === "all" ||
    doc.uploadedById === user.id ||
    doc.allowedUserIds.includes(user.id)
  );
}
