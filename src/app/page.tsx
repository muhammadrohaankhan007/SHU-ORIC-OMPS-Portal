"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileCheck2,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { PortalShell } from "@/components/PortalShell";
import { useAuth } from "@/components/AuthProvider";
import { formatPstDate, formatPstDateTime } from "@/lib/format";

interface DashboardData {
  roleSlug: string;
  roleName: string;
  scope: string;
  summary: {
    totalTasks: number;
    completedTasks: number;
    inProgressTasks: number;
    overdueCount: number;
    pendingApprovalsCount: number;
    responsibilitiesCount: number;
    activeWorkflowsCount: number;
    documentsCount: number;
    totalKpis: number;
    approvedKpis: number;
    avgKpiProgress: number;
  };
  overdueTasks: Array<{
    id: string;
    taskCode: string;
    title: string;
    dueDate: string;
    priority: string;
    escalationLevel: number;
    assigneeName: string;
    isDemo: boolean;
  }>;
  pendingApprovals: Array<{
    id: string;
    taskCode: string;
    title: string;
    dueDate: string;
    assigneeName: string;
    expectedDeliverable: string;
    isDemo: boolean;
  }>;
  staffSummary: Array<{
    id: string;
    fullName: string;
    designation: string;
    roleSlug: string;
    responsibilitiesCount: number;
    totalTasks: number;
    completedTasks: number;
    overdueTasks: number;
    kpisCount: number;
  }>;
  recentAudit: Array<{
    id: string;
    action: string;
    summary: string;
    actorEmail: string;
    createdAt: string;
  }>;
}

export default function ExecutiveDashboardPage() {
  const { user, can, refreshUser } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [hideDemo, setHideDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyMsg, setBusyMsg] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/dashboard?hideDemo=${hideDemo}`, { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [hideDemo]);

  useEffect(() => {
    if (user) loadDashboard();
  }, [user, loadDashboard]);

  const handleQuickApprove = async (taskId: string, decision: "approved" | "revision_required") => {
    setBusyMsg("Processing approval...");
    const res = await fetch(`/api/v1/tasks/${taskId}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        remarks:
          decision === "approved"
            ? "Approved from Executive Dashboard."
            : "Revision requested from Executive Dashboard.",
        markCompleted: true,
      }),
    });
    const out = await res.json();
    if (!res.ok) {
      alert(out.error || "Approval failed");
    }
    setBusyMsg("");
    await loadDashboard();
    await refreshUser();
  };

  const handleRunEscalations = async () => {
    setBusyMsg("Running escalation rules...");
    const res = await fetch("/api/v1/escalations/run", { method: "POST" });
    const out = await res.json();
    setBusyMsg("");
    if (res.ok && out.summary) {
      alert(
        `Escalation check complete: Evaluated ${out.summary.evaluatedTasks} tasks | Overdue marked: ${out.summary.markedOverdue} | Reminders: ${out.summary.remindersSent} | Manager escalations: ${out.summary.managerEscalations} | Director escalations: ${out.summary.directorEscalations}`
      );
      await loadDashboard();
      await refreshUser();
    }
  };

  return (
    <PortalShell
      title={`${user?.roleName || "ORIC"} Dashboard`}
      subtitle="Live operational visibility computed directly from verified PostgreSQL records — zero fabricated metrics."
      actions={
        <>
          <label className="inline-flex items-center gap-2 text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-lg cursor-pointer">
            <input
              type="checkbox"
              checked={hideDemo}
              onChange={(e) => setHideDemo(e.target.checked)}
              className="accent-[#0D9488]"
            />
            Hide DEMO Records
          </label>
          {can("tasks", "edit") && (
            <button
              onClick={handleRunEscalations}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
            >
              <ShieldAlert className="h-3.5 w-3.5" /> Run Escalation Check
            </button>
          )}
          <button
            onClick={loadDashboard}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F2744] hover:bg-[#163861] text-white text-xs font-semibold"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </>
      }
    >
      {busyMsg && (
        <div className="mb-4 px-4 py-2 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-xs font-medium">
          {busyMsg}
        </div>
      )}

      {loading || !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white rounded-xl border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label="Total Active Tasks"
              value={data.summary.totalTasks}
              sub={`${data.summary.inProgressTasks} in progress • ${data.summary.completedTasks} completed`}
              icon={ClipboardList}
              accent="text-[#0F2744]"
            />
            <MetricCard
              label="Pending Approvals"
              value={data.summary.pendingApprovalsCount}
              sub="Deliverables awaiting sign-off"
              icon={FileCheck2}
              accent="text-indigo-700"
            />
            <MetricCard
              label="Overdue & Escalated"
              value={data.summary.overdueCount}
              sub="Requires management intervention"
              icon={AlertTriangle}
              accent="text-red-600"
            />
            <MetricCard
              label="Verified KPI Progress"
              value={`${data.summary.avgKpiProgress}%`}
              sub={`${data.summary.totalKpis} KPIs • ${data.summary.responsibilitiesCount} Responsibilities`}
              icon={TrendingUp}
              accent="text-[#0D9488]"
            />
          </div>

          {/* Pending Approvals & Overdue Intervention Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Pending Approvals */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="h-4 w-4 text-indigo-600" />
                  <h2 className="text-sm font-bold text-[#0F2744]">Pending Approvals</h2>
                </div>
                <Link href="/tasks" className="text-xs text-[#0D9488] hover:underline font-medium">
                  View all tasks
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {data.pendingApprovals.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No tasks awaiting your approval.
                  </div>
                ) : (
                  data.pendingApprovals.map((item) => (
                    <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono font-semibold text-[#0D9488]">
                            {item.taskCode}
                          </span>
                          {item.isDemo && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                              DEMO
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-slate-900 mt-0.5">{item.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Submitted by {item.assigneeName} • Due {formatPstDate(item.dueDate)}
                        </div>
                      </div>
                      {can("tasks", "approve") && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => handleQuickApprove(item.id, "approved")}
                            className="px-2.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handleQuickApprove(item.id, "revision_required")}
                            className="px-2.5 py-1.5 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-semibold"
                          >
                            Revise
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Overdue & Risks Requiring Intervention */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-red-600" />
                  <h2 className="text-sm font-bold text-[#0F2744]">
                    Overdue Activities &amp; Escalations
                  </h2>
                </div>
                <span className="text-[11px] text-slate-500">
                  {data.overdueTasks.length} flagged
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {data.overdueTasks.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    All visible tasks are on schedule.
                  </div>
                ) : (
                  data.overdueTasks.map((t) => (
                    <div key={t.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono font-semibold text-red-700">
                            {t.taskCode}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-800 font-semibold">
                            Escalation L{t.escalationLevel}
                          </span>
                          {t.isDemo && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                              DEMO
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-slate-900 mt-0.5 truncate">
                          {t.title}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Owner: {t.assigneeName} • Due {formatPstDate(t.dueDate)}
                        </div>
                      </div>
                      <Link
                        href="/tasks"
                        className="px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-50 text-[11px] font-medium text-slate-700 shrink-0"
                      >
                        Inspect
                      </Link>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Core ORIC Staff Accountability Matrix (Visible to internal roles) */}
          {!user?.isExternal && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#0F2744]">
                  ORIC Staff Accountability &amp; Workload Overview
                </h2>
                <Link
                  href="/responsibilities"
                  className="text-xs text-[#0D9488] hover:underline font-medium"
                >
                  Open Responsibility Register
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-5 py-2.5 font-semibold">Staff Member</th>
                      <th className="px-4 py-2.5 font-semibold">Role</th>
                      <th className="px-4 py-2.5 font-semibold text-center">Responsibilities</th>
                      <th className="px-4 py-2.5 font-semibold text-center">Assigned Tasks</th>
                      <th className="px-4 py-2.5 font-semibold text-center">Completed</th>
                      <th className="px-4 py-2.5 font-semibold text-center">Overdue</th>
                      <th className="px-4 py-2.5 font-semibold text-center">Tracked KPIs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.staffSummary.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-semibold text-slate-900">{s.fullName}</td>
                        <td className="px-4 py-3 text-slate-600">{s.designation}</td>
                        <td className="px-4 py-3 text-center font-medium">{s.responsibilitiesCount}</td>
                        <td className="px-4 py-3 text-center font-medium">{s.totalTasks}</td>
                        <td className="px-4 py-3 text-center text-emerald-700 font-semibold">
                          {s.completedTasks}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold ${
                              s.overdueTasks > 0
                                ? "bg-red-100 text-red-700"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {s.overdueTasks}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center font-medium">{s.kpisCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Quick Actions & Recent Audit Trail */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-bold text-[#0F2744] mb-3 flex items-center gap-2">
                <PlayCircle className="h-4 w-4 text-[#0D9488]" /> Quick Operational Actions
              </h3>
              <div className="space-y-2">
                <Link
                  href="/tasks"
                  className="block w-full px-3 py-2 rounded-lg bg-slate-50 hover:bg-teal-50 border border-slate-200 text-xs font-medium text-slate-800"
                >
                  + Create or Manage Operational Tasks
                </Link>
                <Link
                  href="/sops"
                  className="block w-full px-3 py-2 rounded-lg bg-slate-50 hover:bg-teal-50 border border-slate-200 text-xs font-medium text-slate-800"
                >
                  Launch SOP Workflow → Auto-Generate Tasks
                </Link>
                <Link
                  href="/documents"
                  className="block w-full px-3 py-2 rounded-lg bg-slate-50 hover:bg-teal-50 border border-slate-200 text-xs font-medium text-slate-800"
                >
                  Upload Supporting Evidence / Confidential Files
                </Link>
                <Link
                  href="/reports"
                  className="block w-full px-3 py-2 rounded-lg bg-slate-50 hover:bg-teal-50 border border-slate-200 text-xs font-medium text-slate-800"
                >
                  Generate Verified PDF / Excel / CSV Reports
                </Link>
              </div>
            </div>

            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-bold text-[#0F2744] mb-3">
                Recent Governance Audit Trail
              </h3>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {data.recentAudit.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-3 text-xs border-b border-slate-100 pb-2 last:border-0"
                  >
                    <div>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 mr-2">
                        {log.action}
                      </span>
                      <span className="text-slate-800">{log.summary}</span>
                      <div className="text-[10px] text-slate-400 mt-0.5">{log.actorEmail}</div>
                    </div>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      {formatPstDateTime(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </PortalShell>
  );
}

function MetricCard({
  label,
  value,
  sub,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string | number;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-500">{label}</span>
        <Icon className={`h-5 w-5 ${accent}`} />
      </div>
      <div className={`text-2xl font-bold mt-2 ${accent}`}>{value}</div>
      <div className="text-[11px] text-slate-500 mt-1">{sub}</div>
    </div>
  );
}
