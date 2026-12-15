import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db, notifications } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { requireAuth } from "@/lib/rbac";

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  const authErr = requireAuth(user);
  if (authErr || !user) return authErr!;

  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, user.id))
    .orderBy(desc(notifications.createdAt))
    .limit(50);

  return NextResponse.json({ notifications: rows });
}

export async function PATCH(request: Request) {
  const user = await getSessionUser(request);
  const authErr = requireAuth(user);
  if (authErr || !user) return authErr!;

  const body = (await request.json()) as { id?: string; markAll?: boolean };
  if (body.markAll) {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, user.id));
    return NextResponse.json({ ok: true });
  }

  if (body.id) {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, body.id), eq(notifications.userId, user.id)));
  }

  return NextResponse.json({ ok: true });
}
