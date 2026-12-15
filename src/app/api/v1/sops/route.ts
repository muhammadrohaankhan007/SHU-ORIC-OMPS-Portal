import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, sopTemplates, workflowInstances, tasks } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

const stageSchema = z.object({
  stageOrder: z.number().int().min(1),
  name: z.string().min(2),
  description: z.string().default(""),
  defaultRoleSlug: z.string().default("research_officer"),
  dueDaysOffset: z.number().int().min(1).default(7),
  expectedDeliverable: z.string().default(""),
  approvalRequired: z.boolean().default(true),
  checklist: z.array(z.string()).default([]),
});

const createSopSchema = z.object({
  policyCode: z.string().min(3),
  title: z.string().min(3),
  category: z.string().default("Operations"),
  purpose: z.string().default(""),
  scope: z.string().default(""),
  triggerEvent: z.string().default(""),
  requiredInputs: z.string().default(""),
  expectedOutput: z.string().default(""),
  targetDays: z.number().int().min(1).default(14),
  escalationProcess: z.string().default(""),
  version: z.string().default("1.0"),
  stepsJson: z.array(stageSchema).min(1),
});

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  const { errorResponse } = requirePermission(user, "sops", "view");
  if (errorResponse || !user) return errorResponse!;

  const [sops, instances, allTasks] = await Promise.all([
    db
      .select()
      .from(sopTemplates)
      .where(eq(sopTemplates.institutionId, user.institutionId))
      .orderBy(desc(sopTemplates.createdAt)),
    db
      .select()
      .from(workflowInstances)
      .where(eq(workflowInstances.institutionId, user.institutionId))
      .orderBy(desc(workflowInstances.startedAt)),
    db.select().from(tasks).where(eq(tasks.institutionId, user.institutionId)),
  ]);

  const enrichedInstances = instances.map((wf) => {
    const wfTasks = allTasks.filter((t) => t.workflowInstanceId === wf.id);
    const completed = wfTasks.filter((t) => t.status === "completed" || t.status === "approved").length;
    return {
      ...wf,
      sopTitle: sops.find((s) => s.id === wf.sopTemplateId)?.title ?? "SOP",
      totalTasks: wfTasks.length,
      completedTasks: completed,
    };
  });

  return NextResponse.json({ sops, workflows: enrichedInstances });
}

export async function POST(request: Request) {
  const actor = await getSessionUser(request);
  const { errorResponse } = requirePermission(actor, "sops", "create");
  if (errorResponse || !actor) return errorResponse!;

  const body = await request.json();
  const parsed = createSopSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid SOP payload" }, { status: 400 });
  }

  const [created] = await db
    .insert(sopTemplates)
    .values({
      institutionId: actor.institutionId,
      ...parsed.data,
      effectiveDate: new Date(),
      reviewDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      createdById: actor.id,
      isDemo: false,
    })
    .returning();

  await recordAudit({
    institutionId: actor.institutionId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: "SOP_CREATED",
    entityType: "sop_template",
    entityId: created.id,
    summary: `Created SOP ${created.policyCode} v${created.version}: ${created.title}`,
  });

  return NextResponse.json({ sop: created }, { status: 201 });
}
