"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Play, Plus, Workflow, CheckCircle2 } from "lucide-react";
import { PortalShell } from "@/components/PortalShell";
import { useAuth } from "@/components/AuthProvider";
import { formatPstDate } from "@/lib/format";
import type { SopStageDefinition } from "@/db/schema";

interface SopItem {
  id: string;
  policyCode: string;
  title: string;
  category: string;
  purpose: string;
  triggerEvent: string;
  expectedOutput: string;
  targetDays: number;
  version: string;
  stepsJson: SopStageDefinition[];
  isDemo: boolean;
}

interface WorkflowRow {
  id: string;
  title: string;
  sopTitle: string;
  initiativeCategory: string | null;
  status: string;
  startedAt: string;
  totalTasks: number;
  completedTasks: number;
  isDemo: boolean;
}

export default function SopsPage() {
  const { can, refreshUser } = useAuth();
  const [sops, setSops] = useState<SopItem[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowRow[]>([]);
  const [resps, setResps] = useState<Array<{ id: string; code: string; title: string }>>([]);
  const [launchSop, setLaunchSop] = useState<SopItem | null>(null);
  const [launchTitle, setLaunchTitle] = useState("");
  const [launchRespId, setLaunchRespId] = useState("");
  const [launchCategory, setLaunchCategory] = useState("Industry engagement");
  const [showCreateSop, setShowCreateSop] = useState(false);

  const [newSop, setNewSop] = useState({
    policyCode: "",
    title: "",
    category: "Operations",
    purpose: "",
    triggerEvent: "",
    expectedOutput: "",
    targetDays: 14,
    stage1Name: "Initial Assessment & Inputs",
    stage1Role: "research_officer",
    stage2Name: "Review & Authorization",
    stage2Role: "manager_research_admin",
  });

  const loadData = useCallback(async () => {
    const [sRes, rRes] = await Promise.all([
      fetch("/api/v1/sops", { cache: "no-store" }),
      fetch("/api/v1/responsibilities"),
    ]);
    if (sRes.ok) {
      const d = await sRes.json();
      setSops(d.sops || []);
      setWorkflows(d.workflows || []);
    }
    if (rRes.ok) {
      const d = await rRes.json();
      setResps(d.responsibilities || []);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!launchSop) return;
    const res = await fetch(`/api/v1/sops/${launchSop.id}/launch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: launchTitle,
        responsibilityId: launchRespId || null,
        initiativeCategory: launchCategory,
      }),
    });
    const out = await res.json();
    if (!res.ok) {
      alert(out.error || "Failed to launch workflow");
      return;
    }
    alert(
      `Workflow "${out.workflow.title}" launched! Automatically generated ${out.generatedTasks.length} actionable tasks with owners, deadlines, and notifications.`
    );
    setLaunchSop(null);
    setLaunchTitle("");
    await loadData();
    await refreshUser();
  };

  const handleCreateSop = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/v1/sops", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        policyCode: newSop.policyCode,
        title: newSop.title,
        category: newSop.category,
        purpose: newSop.purpose,
        triggerEvent: newSop.triggerEvent,
        expectedOutput: newSop.expectedOutput,
        targetDays: newSop.targetDays,
        stepsJson: [
          {
            stageOrder: 1,
            name: newSop.stage1Name,
            description: "Execute stage 1 deliverables",
            defaultRoleSlug: newSop.stage1Role,
            dueDaysOffset: Math.max(2, Math.floor(newSop.targetDays / 2)),
            expectedDeliverable: "Stage 1 Draft Package",
            approvalRequired: false,
            checklist: ["Verify required inputs", "Document findings"],
          },
          {
            stageOrder: 2,
            name: newSop.stage2Name,
            description: "Review and authorize final output",
            defaultRoleSlug: newSop.stage2Role,
            dueDaysOffset: newSop.targetDays,
            expectedDeliverable: newSop.expectedOutput || "Final Approved Deliverable",
            approvalRequired: true,
            checklist: ["Verify compliance", "Issue formal sign-off"],
          },
        ],
      }),
    });
    const out = await res.json();
    if (!res.ok) {
      alert(out.error || "Failed to create SOP");
      return;
    }
    setShowCreateSop(false);
    setNewSop((s) => ({ ...s, policyCode: "", title: "" }));
    await loadData();
  };

  return (
    <PortalShell
      title="SOP Repository & Workflow Engine"
      subtitle="Convert versioned ORIC Standard Operating Procedures into live workflow instances that auto-generate assigned tasks."
      actions={
        can("sops", "create") ? (
          <button
            onClick={() => setShowCreateSop(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-semibold"
          >
            <Plus className="h-4 w-4" /> New SOP Template
          </button>
        ) : undefined
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* SOP Templates */}
        <div className="lg:col-span-2 space-y-4">
          <h2 className="text-sm font-bold text-[#0F2744]">
            Executable SOP Templates ({sops.length})
          </h2>
          {sops.map((sop) => (
            <div key={sop.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-[#0D9488]">
                      {sop.policyCode}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                      v{sop.version} • {sop.targetDays}d SLA
                    </span>
                    {sop.isDemo && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                        DEMO
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-[#0F2744] mt-1">{sop.title}</h3>
                  <p className="text-xs text-slate-600 mt-1">{sop.purpose}</p>
                </div>
                {can("tasks", "create") && (
                  <button
                    onClick={() => {
                      setLaunchSop(sop);
                      setLaunchTitle(`${sop.title} — Execution`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F2744] hover:bg-[#163861] text-white text-xs font-semibold shrink-0"
                  >
                    <Play className="h-3.5 w-3.5" /> Launch Workflow
                  </button>
                )}
              </div>

              <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500">
                  Sequential Stages ({sop.stepsJson.length} auto-generated tasks):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {sop.stepsJson.map((st) => (
                    <div
                      key={st.stageOrder}
                      className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px]"
                    >
                      <div className="font-semibold text-[#0F2744]">
                        Stage {st.stageOrder}: {st.name}
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        Role: {st.defaultRoleSlug} • +{st.dueDaysOffset}d •{" "}
                        {st.approvalRequired ? "Approval Gated" : "Standard"}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Running Workflow Instances */}
        <div className="space-y-4">
          <h2 className="text-sm font-bold text-[#0F2744]">
            Active Workflow Instances ({workflows.length})
          </h2>
          <div className="space-y-3">
            {workflows.map((wf) => {
              const pct = wf.totalTasks > 0 ? Math.round((wf.completedTasks / wf.totalTasks) * 100) : 0;
              return (
                <div key={wf.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase text-[#0D9488] flex items-center gap-1">
                      <Workflow className="h-3 w-3" /> {wf.status}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Started {formatPstDate(wf.startedAt)}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-900 mt-1">{wf.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{wf.sopTitle}</div>
                  <div className="mt-3">
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-600">
                        {wf.completedTasks} / {wf.totalTasks} tasks completed
                      </span>
                      <span className="font-bold text-[#0F2744]">{pct}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div className="h-full bg-[#0D9488]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Launch Workflow Modal */}
      {launchSop && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleLaunch}
            className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl space-y-4 text-xs"
          >
            <h3 className="text-base font-bold text-[#0F2744] flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#0D9488]" /> Launch {launchSop.policyCode}
            </h3>
            <p className="text-slate-600">
              Launching this SOP will automatically generate{" "}
              <strong>{launchSop.stepsJson.length} actionable tasks</strong> assigned to the
              configured ORIC roles with deadlines, checklists, and notifications.
            </p>
            <div>
              <label className="font-semibold text-slate-700">Workflow Initiative Title *</label>
              <input
                required
                value={launchTitle}
                onChange={(e) => setLaunchTitle(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Linked Responsibility</label>
              <select
                value={launchRespId}
                onChange={(e) => setLaunchRespId(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
              >
                <option value="">None</option>
                {resps.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {r.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700">Initiative Category</label>
              <input
                value={launchCategory}
                onChange={(e) => setLaunchCategory(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => setLaunchSop(null)}
                className="px-4 py-2 rounded-lg border border-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0D9488] text-white font-semibold"
              >
                Launch &amp; Generate Tasks
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create SOP Modal */}
      {showCreateSop && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSop}
            className="bg-white rounded-xl max-w-xl w-full p-6 shadow-xl space-y-3 text-xs max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-base font-bold text-[#0F2744]">Create Reusable SOP Template</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold">Policy / SOP Code *</label>
                <input
                  required
                  placeholder="SOP-ORIC-010"
                  value={newSop.policyCode}
                  onChange={(e) => setNewSop({ ...newSop, policyCode: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold">Target Days</label>
                <input
                  type="number"
                  min={1}
                  value={newSop.targetDays}
                  onChange={(e) => setNewSop({ ...newSop, targetDays: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="font-semibold">SOP Title *</label>
                <input
                  required
                  value={newSop.title}
                  onChange={(e) => setNewSop({ ...newSop, title: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="font-semibold">Purpose</label>
                <textarea
                  rows={2}
                  value={newSop.purpose}
                  onChange={(e) => setNewSop({ ...newSop, purpose: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold">Stage 1 Name</label>
                <input
                  value={newSop.stage1Name}
                  onChange={(e) => setNewSop({ ...newSop, stage1Name: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold">Stage 1 Role Slug</label>
                <select
                  value={newSop.stage1Role}
                  onChange={(e) => setNewSop({ ...newSop, stage1Role: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                >
                  <option value="research_officer">research_officer</option>
                  <option value="manager_bic">manager_bic</option>
                  <option value="manager_research_admin">manager_research_admin</option>
                  <option value="director_oric">director_oric</option>
                </select>
              </div>
              <div>
                <label className="font-semibold">Stage 2 Name</label>
                <input
                  value={newSop.stage2Name}
                  onChange={(e) => setNewSop({ ...newSop, stage2Name: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold">Stage 2 Role Slug</label>
                <select
                  value={newSop.stage2Role}
                  onChange={(e) => setNewSop({ ...newSop, stage2Role: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                >
                  <option value="manager_research_admin">manager_research_admin</option>
                  <option value="manager_bic">manager_bic</option>
                  <option value="director_oric">director_oric</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                onClick={() => setShowCreateSop(false)}
                className="px-4 py-2 rounded-lg border border-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0F2744] text-white font-semibold"
              >
                Save SOP Template
              </button>
            </div>
          </form>
        </div>
      )}
    </PortalShell>
  );
}
