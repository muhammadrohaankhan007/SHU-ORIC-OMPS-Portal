import { NextResponse } from "next/server";
import { clearSessionCookie, getSessionUser } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (user) {
    await recordAudit({
      institutionId: user.institutionId,
      actorId: user.id,
      actorEmail: user.email,
      action: "USER_LOGOUT",
      entityType: "user",
      entityId: user.id,
      summary: `${user.fullName} signed out`,
    });
  }
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
