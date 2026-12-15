import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, users } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { createSessionToken, loadSessionUserById, setSessionCookie } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    await ensureDatabaseReady();
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Valid email and password are required" }, { status: 400 });
    }

    const email = parsed.data.email.trim().toLowerCase();
    const [found] = await db.select().from(users).where(eq(users.email, email)).limit(1);

    if (!found || !found.isActive) {
      return NextResponse.json({ error: "Invalid credentials or inactive account" }, { status: 401 });
    }

    const valid = await bcrypt.compare(parsed.data.password, found.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }

    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, found.id));

    const token = await createSessionToken(found.id);
    await setSessionCookie(token);

    const sessionUser = await loadSessionUserById(found.id);

    await recordAudit({
      institutionId: found.institutionId,
      actorId: found.id,
      actorEmail: found.email,
      action: "USER_LOGIN",
      entityType: "user",
      entityId: found.id,
      summary: `${found.fullName} signed in to OMPS`,
    });

    return NextResponse.json({ user: sessionUser, token });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
