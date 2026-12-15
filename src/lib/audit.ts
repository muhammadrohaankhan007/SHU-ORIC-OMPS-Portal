import { db, auditLogs } from "@/db";

export async function recordAudit(params: {
  institutionId?: string | null;
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  changes?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<void> {
  await db.insert(auditLogs).values({
    institutionId: params.institutionId ?? null,
    actorId: params.actorId ?? null,
    actorEmail: params.actorEmail ?? null,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId ?? null,
    summary: params.summary,
    changesJson: params.changes ?? null,
    ipAddress: params.ipAddress ?? null,
  });
}
