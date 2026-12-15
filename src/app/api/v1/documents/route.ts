import { NextResponse } from "next/server";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { desc, eq } from "drizzle-orm";
import { db, documents, documentVersions, users, DOC_CLASSIFICATIONS, type DocClassification } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { canAccessDocument, requirePermission } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15MB

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  const { errorResponse } = requirePermission(user, "documents", "view");
  if (errorResponse || !user) return errorResponse!;

  const [allDocs, allVersions, allUsers] = await Promise.all([
    db
      .select()
      .from(documents)
      .where(eq(documents.institutionId, user.institutionId))
      .orderBy(desc(documents.updatedAt)),
    db.select().from(documentVersions).orderBy(desc(documentVersions.versionNumber)),
    db
      .select({ id: users.id, fullName: users.fullName })
      .from(users)
      .where(eq(users.institutionId, user.institutionId)),
  ]);

  const userMap = Object.fromEntries(allUsers.map((u) => [u.id, u.fullName]));

  // Strict server-side confidential & external access filtering
  const visible = allDocs
    .filter((doc) => canAccessDocument(user, doc))
    .map((doc) => ({
      ...doc,
      uploadedByName: userMap[doc.uploadedById] ?? "Unknown",
      versions: allVersions
        .filter((v) => v.documentId === doc.id)
        .map((v) => ({
          id: v.id,
          versionNumber: v.versionNumber,
          fileName: v.fileName,
          mimeType: v.mimeType,
          sizeBytes: v.sizeBytes,
          sha256: v.sha256,
          changeNotes: v.changeNotes,
          createdAt: v.createdAt,
        })),
    }));

  return NextResponse.json({ documents: visible });
}

export async function POST(request: Request) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "documents", "create");
  if (errorResponse || !actor) return errorResponse!;

  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  const title = String(formData.get("title") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const category = String(formData.get("category") || "Evidence").trim();
  const classificationRaw = String(formData.get("classification") || "internal").trim();
  const linkedEntityType = formData.get("linkedEntityType")
    ? String(formData.get("linkedEntityType"))
    : null;
  const linkedEntityId = formData.get("linkedEntityId")
    ? String(formData.get("linkedEntityId"))
    : null;
  const allowedUsersRaw = formData.get("allowedUserIds")
    ? String(formData.get("allowedUserIds"))
    : "";

  if (!file || !title) {
    return NextResponse.json({ error: "Document title and file are required" }, { status: 400 });
  }

  if (file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: "File exceeds 15MB limit" }, { status: 400 });
  }

  const classification: DocClassification = DOC_CLASSIFICATIONS.includes(
    classificationRaw as DocClassification
  )
    ? (classificationRaw as DocClassification)
    : "internal";

  const allowedUserIds = allowedUsersRaw
    ? allowedUsersRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [actor.id];
  if (!allowedUserIds.includes(actor.id)) {
    allowedUserIds.push(actor.id);
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");

  const uploadDir = path.resolve(process.cwd(), process.env.UPLOAD_DIR || "./storage/uploads");
  fs.mkdirSync(uploadDir, { recursive: true });

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storedFileName = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${safeName}`;
  const storagePath = path.join(uploadDir, storedFileName);
  fs.writeFileSync(storagePath, buffer);

  const existing = await db
    .select({ id: documents.id })
    .from(documents)
    .where(eq(documents.institutionId, actor.institutionId));
  const docCode = `DOC-${new Date().getFullYear()}-${String(existing.length + 1).padStart(4, "0")}`;

  const [doc] = await db
    .insert(documents)
    .values({
      institutionId: actor.institutionId,
      docCode,
      title,
      description,
      category,
      classification,
      allowedUserIds,
      currentVersion: 1,
      uploadedById: actor.id,
      linkedEntityType,
      linkedEntityId: linkedEntityId || null,
      isDemo: false,
    })
    .returning();

  const [ver] = await db
    .insert(documentVersions)
    .values({
      documentId: doc.id,
      versionNumber: 1,
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      sizeBytes: buffer.length,
      storagePath,
      sha256,
      uploadedById: actor.id,
      changeNotes: "Initial upload",
    })
    .returning();

  await recordAudit({
    institutionId: actor.institutionId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: "DOCUMENT_UPLOADED",
    entityType: "document",
    entityId: doc.id,
    summary: `Uploaded ${doc.docCode} (${doc.classification}): ${doc.title}`,
  });

  return NextResponse.json({ document: doc, version: ver }, { status: 201 });
}
