import { NextResponse } from "next/server";
import fs from "fs";
import { and, desc, eq } from "drizzle-orm";
import { db, documents, documentVersions } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { canAccessDocument, requireAuth } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  const authErr = requireAuth(user);
  if (authErr || !user) return authErr!;

  const { id } = await context.params;
  const [doc] = await db
    .select()
    .from(documents)
    .where(and(eq(documents.id, id), eq(documents.institutionId, user.institutionId)))
    .limit(1);

  if (!doc) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }

  // Enforce server-side confidentiality & external sharing controls
  if (!canAccessDocument(user, doc)) {
    await recordAudit({
      institutionId: user.institutionId,
      actorId: user.id,
      actorEmail: user.email,
      action: "DOCUMENT_ACCESS_DENIED",
      entityType: "document",
      entityId: doc.id,
      summary: `Blocked unauthorized access attempt to ${doc.classification} document ${doc.docCode}`,
    });
    return NextResponse.json(
      { error: "Forbidden: You are not authorized to access this confidential document." },
      { status: 403 }
    );
  }

  const [latest] = await db
    .select()
    .from(documentVersions)
    .where(eq(documentVersions.documentId, doc.id))
    .orderBy(desc(documentVersions.versionNumber))
    .limit(1);

  if (!latest || !fs.existsSync(latest.storagePath)) {
    return NextResponse.json({ error: "Document file binary not found on storage" }, { status: 404 });
  }

  const fileBuffer = fs.readFileSync(latest.storagePath);

  await recordAudit({
    institutionId: user.institutionId,
    actorId: user.id,
    actorEmail: user.email,
    action: "DOCUMENT_DOWNLOADED",
    entityType: "document",
    entityId: doc.id,
    summary: `Downloaded ${doc.docCode} v${latest.versionNumber}`,
  });

  return new NextResponse(fileBuffer, {
    status: 200,
    headers: {
      "Content-Type": latest.mimeType || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(latest.fileName)}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
