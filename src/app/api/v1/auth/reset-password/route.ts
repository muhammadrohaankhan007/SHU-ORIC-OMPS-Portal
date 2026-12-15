import { NextResponse } from "next/server";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, users } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { recordAudit } from "@/lib/audit";

const requestSchema = z.object({
  mode: z.enum(["request", "confirm"]),
  email: z.string().email(),
  token: z.string().optional(),
  newPassword: z.string().min(8).optional(),
});

export async function POST(request: Request) {
  await ensureDatabaseReady();
  const body = await request.json();
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid password reset request" }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

  if (parsed.data.mode === "request") {
    if (!user) {
      return NextResponse.json({
        message: "If an account exists for that email, a reset token has been generated.",
      });
    }
    const rawToken = crypto.randomBytes(16).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expires = new Date(Date.now() + 30 * 60 * 1000);

    await db
      .update(users)
      .set({ resetTokenHash: tokenHash, resetTokenExpires: expires })
      .where(eq(users.id, user.id));

    await recordAudit({
      institutionId: user.institutionId,
      actorId: user.id,
      actorEmail: user.email,
      action: "PASSWORD_RESET_REQUESTED",
      entityType: "user",
      entityId: user.id,
      summary: `Password reset requested for ${user.email}`,
    });

    return NextResponse.json({
      message: "Password reset token issued (in production, dispatched via configured SMTP).",
      devResetToken: process.env.NODE_ENV === "production" ? undefined : rawToken,
    });
  }

  if (!user || !parsed.data.token || !parsed.data.newPassword) {
    return NextResponse.json({ error: "Token and new password (min 8 chars) required" }, { status: 400 });
  }

  const expectedHash = crypto.createHash("sha256").update(parsed.data.token).digest("hex");
  if (
    !user.resetTokenHash ||
    user.resetTokenHash !== expectedHash ||
    !user.resetTokenExpires ||
    user.resetTokenExpires.getTime() < Date.now()
  ) {
    return NextResponse.json({ error: "Invalid or expired reset token" }, { status: 400 });
  }

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
  await db
    .update(users)
    .set({
      passwordHash,
      resetTokenHash: null,
      resetTokenExpires: null,
      updatedAt: new Date(),
    })
    .where(eq(users.id, user.id));

  await recordAudit({
    institutionId: user.institutionId,
    actorId: user.id,
    actorEmail: user.email,
    action: "PASSWORD_RESET_COMPLETED",
    entityType: "user",
    entityId: user.id,
    summary: `Password updated via reset token for ${user.email}`,
  });

  return NextResponse.json({ ok: true, message: "Password updated successfully" });
}
