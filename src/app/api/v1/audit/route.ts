import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db, auditLogs } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";

export async function GET(request: Request) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "audit", "view");
  if (errorResponse || !actor) return errorResponse!;

  const logs = await db
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.institutionId, actor.institutionId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(100);

  return NextResponse.json({ logs });
}
