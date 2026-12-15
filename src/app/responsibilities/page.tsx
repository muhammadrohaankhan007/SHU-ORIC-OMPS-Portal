"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Plus, Download, ClipboardList } from "lucide-react";
import { PortalShell } from "@/components/PortalShell";
import { useAuth } from "@/components/AuthProvider";
import { exportToCsv, exportToExcel, exportToPdf } from "@/lib/export";

interface ResponsibilityRow {
  id: string;
  code: string;
  title: string;
  description: string;
  functionalCategory: string;
  moduleKey: string;
  responsibleUser: { id: string; fullName: string; designation: string } | null;
  accountableUser: { id: string; fullName: string } | null;
  sop: { id: string; policyCode: string; title: string } | null;
  requiredInputs: string;
  workflowStages: string[];
  expectedDeliverables: string;
  performanceIndicators: string;
  targetCompletionDays: number;
  approvalRequired: boolean;
  reportingFrequency: string;
  completionEvidence: string;
  linkedTasksCount: number;
  linkedKpisCount: number;
  isDemo: boolean;
}

export default function ResponsibilitiesPage() {
  const { can } = useAuth();
  const [items, setItems] = useState<ResponsibilityRow[]>([]);
  const [users, setUsers] = useState<Array<{ id: string; fullName: string; designation: string }>>([]);
  const [sops, setSops] = useState<Array<{ id: string; policyCode: string; title: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [filterStaff, setFilterStaff] = useState("all");
  const [showModal, setShowModal] = useState(false);

  // Create form state
  const [form, setForm] = useState({
    title: "",
    description: "",
    functionalCategory: "Research & Grants",
    moduleKey: "research_grants",
    responsibleUserId: "",
    accountableUserId: "",
    sopId: "",
    requiredInputs: "",
    workflowStagesText: "Initiation, Execution, Review, Approval",
    expectedDeliverables: "",
    performanceIndicators: "",
    targetCompletionDays: 14,
    approvalRequired: true,
    reportingFrequency: "Monthly",
    completionEvidence: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    const [rRes, uRes, sRes] = await Promise.all([
      fetch("/api/v1/responsibilities"),
      fetch("/api/v1/users"),
      fetch("/api/v1/sops"),
    ]);
    if (rRes.ok) {
      const d = await rRes.json();
      setItems(d.responsibilities || []);
    }
    if (uRes.ok) {
      const d = await uRes.json();
      const list = d.users || [];
      setUsers(list);
      if (list.length > 0) {
        setForm((f) => ({
          ...f,
          responsibleUserId: f.responsibleUserId || list[0].id,
          accountableUserId: f.accountableUserId || list[0].id,
        }));
      }
    }
    if (sRes.ok) {
      const d = await sRes.json();
      setSops(d.sops || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/v1/responsibilities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        sopId: form.sopId || null,
        workflowStages: form.workflowStagesText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    });
    const out = await res.json();
    if (!res.ok) {
      alert(out.error || "Failed to create responsibility");
      return;
    }
    setShowModal(false);
    setForm((f) => ({ ...f, title: "", description: "", expectedDeliverables: "" }));
    await loadData();
  };

  const filtered =
    filterStaff === "all"
      ? items
      : items.filter((i) => i.responsibleUser?.id === filterStaff);

  const exportRows = filtered.map((r) => ({
    Code: r.code,
    Title: r.title,
    Category: r.functionalCategory,
    Module: r.moduleKey,
    Responsible: r.responsibleUser?.fullName ?? "",
    Accountable: r.accountableUser?.fullName ?? "",
    SOP: r.sop?.policyCode ?? "None",
    Deliverables: r.expectedDeliverables,
    TargetDays: r.targetCompletionDays,
    Frequency: r.reportingFrequency,
    LinkedTasks: r.linkedTasksCount,
    LinkedKPIs: r.linkedKpisCount,
    DataOrigin: r.isDemo ? "DEMO" : "PRODUCTION",
  }));

  return (
    <PortalShell
      title="Universal Responsibility Register"
      subtitle="Every ORIC job responsibility mapped to its operational module, SOP workflow, tasks, and KPIs."
      actions={
        <>
          <button
            onClick={() => exportToCsv("shu-oric-responsibilities", exportRows)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            onClick={() => exportToExcel("shu-oric-responsibilities", "Responsibilities", exportRows)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Excel
          </button>
          <button
            onClick={() =>
              exportToPdf(
                "shu-oric-responsibilities",
                "Responsibility Register",
                `Generated from verified OMPS records (${filtered.length} entries)`,
                ["Code", "Title", "Category", "Responsible", "SOP", "Target Days", "Tasks", "KPIs"],
                filtered.map((r) => [
                  r.code,
                  r.title,
                  r.functionalCategory,
                  r.responsibleUser?.fullName ?? "",
                  r.sop?.policyCode ?? "—",
                  r.targetCompletionDays,
                  r.linkedTasksCount,
                  r.linkedKpisCount,
                ])
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> PDF
          </button>
          {can("responsibilities", "create") && (
            <button
              onClick={() => setShowModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-semibold"
            >
              <Plus className="h-4 w-4" /> Register Responsibility
            </button>
          )}
        </>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <select
          value={filterStaff}
          onChange={(e) => setFilterStaff(e.target.value)}
          className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
        >
          <option value="all">All Responsible Staff ({items.length})</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.fullName} — {u.designation}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="h-48 bg-white rounded-xl border border-slate-200 animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((r) => (
            <div
              key={r.id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:border-[#0D9488] transition"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-bold text-[#0D9488]">{r.code}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                    {r.functionalCategory}
                  </span>
                  {r.isDemo && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                      DEMO
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-slate-500 shrink-0">
                  {r.reportingFrequency} • {r.targetCompletionDays}d SLA
                </span>
              </div>

              <h3 className="text-sm font-bold text-[#0F2744] mt-2">{r.title}</h3>
              <p className="text-xs text-slate-600 mt-1">{r.description}</p>

              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] bg-slate-50 p-3 rounded-lg border border-slate-100">
                <div>
                  <span className="text-slate-400">Responsible:</span>{" "}
                  <span className="font-semibold text-slate-800">
                    {r.responsibleUser?.fullName ?? "—"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400">Accountable:</span>{" "}
                  <span className="font-semibold text-slate-800">
                    {r.accountableUser?.fullName ?? "—"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400">Linked SOP:</span>{" "}
                  <span className="font-semibold text-[#0D9488]">{r.sop?.policyCode ?? "—"}</span>
                </div>
                <div>
                  <span className="text-slate-400">Execution:</span>{" "}
                  <span className="font-semibold text-slate-800">
                    {r.linkedTasksCount} Tasks • {r.linkedKpisCount} KPIs
                  </span>
                </div>
              </div>

              {r.workflowStages.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {r.workflowStages.map((st, idx) => (
                    <span
                      key={idx}
                      className="text-[10px] px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 font-medium"
                    >
                      {idx + 1}. {st}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-3 text-[11px] text-slate-600">
                <strong>Deliverables:</strong> {r.expectedDeliverables || "—"}
              </div>
              <div className="mt-1 text-[11px] text-slate-600">
                <strong>Evidence:</strong> {r.completionEvidence || "—"}
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-base font-bold text-[#0F2744] flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-[#0D9488]" /> Register New ORIC Responsibility
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700">Responsibility Title *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700">Description *</label>
                <textarea
                  required
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Functional Category</label>
                <input
                  value={form.functionalCategory}
                  onChange={(e) => setForm({ ...form, functionalCategory: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Target Module Key</label>
                <input
                  value={form.moduleKey}
                  onChange={(e) => setForm({ ...form, moduleKey: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Responsible Person *</label>
                <select
                  required
                  value={form.responsibleUserId}
                  onChange={(e) => setForm({ ...form, responsibleUserId: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Accountable Authority *</label>
                <select
                  required
                  value={form.accountableUserId}
                  onChange={(e) => setForm({ ...form, accountableUserId: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Governing SOP</label>
                <select
                  value={form.sopId}
                  onChange={(e) => setForm({ ...form, sopId: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                >
                  <option value="">None</option>
                  {sops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.policyCode} — {s.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Target Completion (Days)</label>
                <input
                  type="number"
                  min={1}
                  value={form.targetCompletionDays}
                  onChange={(e) => setForm({ ...form, targetCompletionDays: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700">
                  Workflow Stages (comma-separated)
                </label>
                <input
                  value={form.workflowStagesText}
                  onChange={(e) => setForm({ ...form, workflowStagesText: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700">Expected Deliverables</label>
                <input
                  value={form.expectedDeliverables}
                  onChange={(e) => setForm({ ...form, expectedDeliverables: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700">Completion Evidence Standard</label>
                <input
                  value={form.completionEvidence}
                  onChange={(e) => setForm({ ...form, completionEvidence: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0F2744] text-white text-xs font-semibold"
              >
                Save Responsibility
              </button>
            </div>
          </form>
        </div>
      )}
    </PortalShell>
  );
}
