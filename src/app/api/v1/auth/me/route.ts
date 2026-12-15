import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db, notifications } from "@/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  const [unreadRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, user.id), eq(notifications.isRead, false)));

  return NextResponse.json({
    user,
    unreadNotifications: unreadRow?.count ?? 0,
  });
}
