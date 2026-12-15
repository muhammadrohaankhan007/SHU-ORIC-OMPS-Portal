import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, tasks, responsibilities, sopTemplates, kpis, documents } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { canAccessDocument, requireAuth } from "@/lib/rbac";

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  const authErr = requireAuth(user);
  if (authErr || !user) return authErr!;

  const q = (new URL(request.url).searchParams.get("q") || "").trim().toLowerCase();
  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const [allTasks, allResps, allSops, allKpis, allDocs] = await Promise.all([
    db.select().from(tasks).where(eq(tasks.institutionId, user.institutionId)),
    db.select().from(responsibilities).where(eq(responsibilities.institutionId, user.institutionId)),
    db.select().from(sopTemplates).where(eq(sopTemplates.institutionId, user.institutionId)),
    db.select().from(kpis).where(eq(kpis.institutionId, user.institutionId)),
    db.select().from(documents).where(eq(documents.institutionId, user.institutionId)),
  ]);

  const results: Array<{
    type: string;
    id: string;
    code: string;
    title: string;
    subtitle: string;
    href: string;
    isDemo: boolean;
  }> = [];

  for (const t of allTasks) {
    if (
      user.isExternal &&
      t.assignedToId !== user.id &&
      !t.supportingUserIds.includes(user.id)
    ) {
      continue;
    }
    if (
      t.title.toLowerCase().includes(q) ||
      t.taskCode.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q)
    ) {
      results.push({
        type: "Task",
        id: t.id,
        code: t.taskCode,
        title: t.title,
        subtitle: `${t.category} • ${t.status}`,
        href: "/tasks",
        isDemo: t.isDemo,
      });
    }
  }

  if (!user.isExternal) {
    for (const r of allResps) {
      if (
        r.title.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.functionalCategory.toLowerCase().includes(q)
      ) {
        results.push({
          type: "Responsibility",
          id: r.id,
          code: r.code,
          title: r.title,
          subtitle: r.functionalCategory,
          href: "/responsibilities",
          isDemo: r.isDemo,
        });
      }
    }

    for (const s of allSops) {
      if (s.title.toLowerCase().includes(q) || s.policyCode.toLowerCase().includes(q)) {
        results.push({
          type: "SOP",
          id: s.id,
          code: s.policyCode,
          title: s.title,
          subtitle: `v${s.version} • ${s.category}`,
          href: "/sops",
          isDemo: s.isDemo,
        });
      }
    }

    for (const k of allKpis) {
      if (k.title.toLowerCase().includes(q) || k.code.toLowerCase().includes(q)) {
        results.push({
          type: "KPI",
          id: k.id,
          code: k.code,
          title: k.title,
          subtitle: `Target: ${k.annualTarget} ${k.unit}`,
          href: "/kpis",
          isDemo: k.isDemo,
        });
      }
    }
  }

  for (const d of allDocs) {
    if (!canAccessDocument(user, d)) continue;
    if (d.title.toLowerCase().includes(q) || d.docCode.toLowerCase().includes(q)) {
      results.push({
        type: "Document",
        id: d.id,
        code: d.docCode,
        title: d.title,
        subtitle: `${d.classification.toUpperCase()} • v${d.currentVersion}`,
        href: "/documents",
        isDemo: d.isDemo,
      });
    }
  }

  return NextResponse.json({ results: results.slice(0, 25) });
}
