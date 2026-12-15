"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Plus, Download, CheckCircle2, PlusCircle } from "lucide-react";
import { PortalShell } from "@/components/PortalShell";
import { useAuth } from "@/components/AuthProvider";
import { exportToCsv, exportToExcel, exportToPdf } from "@/lib/export";

interface KpiRow {
  id: string;
  code: string;
  title: string;
  measurementDefinition: string;
  annualTarget: string;
  quarterlyTarget: string;
  actualAchievement: string;
  unit: string;
  weightPercent: string;
  reportingFrequency: string;
  approvalStatus: string;
  progressPercent: number;
  isDemo: boolean;
  responsibleUser: { id: string; fullName: string; designation: string } | null;
  records: Array<{ id: string; sourceEntityKey: string; deltaValue: string; notes: string }>;
}

export default function KpisPage() {
  const { can } = useAuth();
  const [kpis, setKpis] = useState<KpiRow[]>([]);
  const [users, setUsers] = useState<Array<{ id: string; fullName: string }>>([]);
  const [filterUser, setFilterUser] = useState("all");
  const [recordModalKpi, setRecordModalKpi] = useState<KpiRow | null>(null);
  const [sourceKey, setSourceKey] = useState("");
  const [deltaValue, setDeltaValue] = useState(1);
  const [notes, setNotes] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const [newKpi, setNewKpi] = useState({
    title: "",
    responsibleUserId: "",
    measurementDefinition: "",
    annualTarget: 10,
    quarterlyTarget: 3,
    unit: "count",
    weightPercent: 10,
    reportingFrequency: "Quarterly",
  });

  const loadData = useCallback(async () => {
    const [kRes, uRes] = await Promise.all([
      fetch("/api/v1/kpis", { cache: "no-store" }),
      fetch("/api/v1/users"),
    ]);
    if (kRes.ok) {
      const d = await kRes.json();
      setKpis(d.kpis || []);
    }
    if (uRes.ok) {
      const d = await uRes.json();
      const list = d.users || [];
      setUsers(list);
      if (list.length > 0) {
        setNewKpi((k) => ({ ...k, responsibleUserId: k.responsibleUserId || list[0].id }));
      }
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleLogAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordModalKpi) return;
    const res = await fetch(`/api/v1/kpis/${recordModalKpi.id}/records`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceEntityKey: sourceKey,
        deltaValue: Number(deltaValue),
        notes,
      }),
    });
    const out = await res.json();
    if (!res.ok) {
      alert(out.error || "Could not log KPI achievement");
      return;
    }
    setRecordModalKpi(null);
    setSourceKey("");
    setNotes("");
    await loadData();
  };

  const handleEditTarget = async (kpi: KpiRow) => {
    const input = prompt(`Edit Annual Target for ${kpi.code} (${kpi.title}):`, kpi.annualTarget);
    if (input === null) return;
    const num = Number(input);
    if (!Number.isFinite(num) || num < 0) return;
    await fetch("/api/v1/kpis", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: kpi.id,
        annualTarget: num,
        quarterlyTarget: Math.round((num / 4) * 100) / 100,
      }),
    });
    await loadData();
  };

  const handleApproveKpi = async (kpiId: string) => {
    await fetch("/api/v1/kpis", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: kpiId, approvalStatus: "approved" }),
    });
    await loadData();
  };

  const handleCreateKpi = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/v1/kpis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newKpi),
    });
    const out = await res.json();
    if (!res.ok) {
      alert(out.error || "Failed to create KPI");
      return;
    }
    setShowCreate(false);
    setNewKpi((k) => ({ ...k, title: "", measurementDefinition: "" }));
    await loadData();
  };

  const filtered =
    filterUser === "all" ? kpis : kpis.filter((k) => k.responsibleUser?.id === filterUser);

  const exportRows = filtered.map((k) => ({
    Code: k.code,
    Title: k.title,
    Staff: k.responsibleUser?.fullName ?? "",
    AnnualTarget: k.annualTarget,
    QuarterlyTarget: k.quarterlyTarget,
    VerifiedActual: k.actualAchievement,
    Unit: k.unit,
    Progress: `${k.progressPercent}%`,
    Weight: `${k.weightPercent}%`,
    Status: k.approvalStatus,
  }));

  return (
    <PortalShell
      title="KPI & Employee Performance Management"
      subtitle="Configurable annual/quarterly targets with verified achievement tracking and duplicate-count prevention."
      actions={
        <>
          <button
            onClick={() => exportToCsv("shu-oric-kpis", exportRows)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-700"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            onClick={() => exportToExcel("shu-oric-kpis", "KPIs", exportRows)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-700"
          >
            <Download className="h-3.5 w-3.5" /> Excel
          </button>
          <button
            onClick={() =>
              exportToPdf(
                "shu-oric-kpis",
                "ORIC Staff KPI Performance Report",
                `Verified database records (${filtered.length} KPIs)`,
                ["Code", "KPI", "Staff", "Annual", "Verified", "Progress", "Status"],
                filtered.map((k) => [
                  k.code,
                  k.title,
                  k.responsibleUser?.fullName ?? "",
                  `${k.annualTarget} ${k.unit}`,
                  `${k.actualAchievement} ${k.unit}`,
                  `${k.progressPercent}%`,
                  k.approvalStatus,
                ])
              )
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-700"
          >
            <Download className="h-3.5 w-3.5" /> PDF
          </button>
          {can("kpis", "create") && (
            <button
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold"
            >
              <Plus className="h-4 w-4" /> New KPI
            </button>
          )}
        </>
      }
    >
      <div className="mb-4">
        <select
          value={filterUser}
          onChange={(e) => setFilterUser(e.target.value)}
          className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
        >
          <option value="all">All ORIC Staff ({kpis.length} KPIs)</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.fullName}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((k) => (
          <div key={k.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold text-[#0D9488]">{k.code}</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                  Weight {k.weightPercent}%
                </span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                    k.approvalStatus === "approved"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {k.approvalStatus.replace("_", " ")}
                </span>
              </div>
              <span className="text-sm font-bold text-[#0F2744]">{k.progressPercent}%</span>
            </div>

            <h3 className="text-sm font-bold text-[#0F2744] mt-2">{k.title}</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Owner: <strong>{k.responsibleUser?.fullName}</strong> • {k.reportingFrequency}
            </p>
            <p className="text-xs text-slate-600 mt-1">{k.measurementDefinition}</p>

            <div className="mt-3">
              <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#0D9488]"
                  style={{ width: `${k.progressPercent}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-slate-600 mt-1.5">
                <span>
                  Verified Actual: <strong>{k.actualAchievement}</strong> {k.unit}
                </span>
                <span>
                  Quarterly: <strong>{k.quarterlyTarget}</strong> • Annual:{" "}
                  <strong>{k.annualTarget}</strong> {k.unit}
                </span>
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap gap-2">
              {can("kpis", "edit") && (
                <>
                  <button
                    onClick={() => setRecordModalKpi(k)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0F2744] text-white text-[11px] font-medium"
                  >
                    <PlusCircle className="h-3 w-3" /> Log Verified Record
                  </button>
                  <button
                    onClick={() => handleEditTarget(k)}
                    className="px-2.5 py-1 rounded-md border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Edit Target
                  </button>
                </>
              )}
              {can("kpis", "approve") && k.approvalStatus !== "approved" && (
                <button
                  onClick={() => handleApproveKpi(k.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-medium"
                >
                  <CheckCircle2 className="h-3 w-3" /> Approve Target
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Log Verified KPI Record Modal */}
      {recordModalKpi && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleLogAchievement}
            className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl space-y-3 text-xs"
          >
            <h3 className="text-base font-bold text-[#0F2744]">
              Log Verified Achievement — {recordModalKpi.code}
            </h3>
            <p className="text-slate-600">
              Each achievement requires a unique Source Entity Key (e.g.{" "}
              <code>FYP-2026-014</code> or <code>GRANT-HEC-009</code>) to prevent duplicate
              counting.
            </p>
            <div>
              <label className="font-semibold">Unique Source Entity Key *</label>
              <input
                required
                placeholder="e.g. GRANT-2026-001"
                value={sourceKey}
                onChange={(e) => setSourceKey(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="font-semibold">Verified Increment ({recordModalKpi.unit}) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={deltaValue}
                onChange={(e) => setDeltaValue(Number(e.target.value))}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="font-semibold">Verification Notes / Evidence Reference *</label>
              <textarea
                required
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => setRecordModalKpi(null)}
                className="px-4 py-2 rounded-lg border border-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0D9488] text-white font-semibold"
              >
                Verify &amp; Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create KPI Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateKpi}
            className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl space-y-3 text-xs"
          >
            <h3 className="text-base font-bold text-[#0F2744]">Configure New KPI</h3>
            <div>
              <label className="font-semibold">KPI Title *</label>
              <input
                required
                value={newKpi.title}
                onChange={(e) => setNewKpi({ ...newKpi, title: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="font-semibold">Responsible Person *</label>
              <select
                required
                value={newKpi.responsibleUserId}
                onChange={(e) => setNewKpi({ ...newKpi, responsibleUserId: e.target.value })}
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
              <label className="font-semibold">Measurement Definition *</label>
              <textarea
                required
                rows={2}
                value={newKpi.measurementDefinition}
                onChange={(e) => setNewKpi({ ...newKpi, measurementDefinition: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="font-semibold">Annual Target</label>
                <input
                  type="number"
                  value={newKpi.annualTarget}
                  onChange={(e) => setNewKpi({ ...newKpi, annualTarget: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold">Quarterly</label>
                <input
                  type="number"
                  value={newKpi.quarterlyTarget}
                  onChange={(e) =>
                    setNewKpi({ ...newKpi, quarterlyTarget: Number(e.target.value) })
                  }
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold">Unit</label>
                <input
                  value={newKpi.unit}
                  onChange={(e) => setNewKpi({ ...newKpi, unit: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-lg border border-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0F2744] text-white font-semibold"
              >
                Create KPI
              </button>
            </div>
          </form>
        </div>
      )}
    </PortalShell>
  );
}
