"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Plus,
  Download,
  List,
  Columns3,
  Calendar as CalendarIcon,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  Paperclip,
  ShieldAlert,
  X,
} from "lucide-react";
import { PortalShell } from "@/components/PortalShell";
import { useAuth } from "@/components/AuthProvider";
import { formatPstDate, STATUS_COLORS, STATUS_LABELS } from "@/lib/format";
import { exportToCsv, exportToExcel, exportToPdf } from "@/lib/export";
import { TASK_STATUSES, TASK_PRIORITIES } from "@/db/schema";

interface TaskItem {
  id: string;
  taskCode: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  dueDate: string;
  progressPercent: number;
  approvalRequired: boolean;
  completionEvidence: string;
  expectedDeliverable: string;
  delayReason: string | null;
  escalationLevel: number;
  recurrenceRule: string | null;
  isDemo: boolean;
  assignee: { id: string; fullName: string } | null;
  accountableManager: { id: string; fullName: string } | null;
  approvalAuthority: { id: string; fullName: string } | null;
  responsibility: { id: string; code: string; title: string } | null;
  kpi: { id: string; code: string; title: string } | null;
  subtasks: Array<{ id: string; title: string; isDone: boolean }>;
  comments: Array<{ id: string; body: string; authorName: string; createdAt: string }>;
  approvals: Array<{ id: string; decision: string; remarks: string; reviewerName: string; createdAt: string }>;
  linkedDocuments: Array<{ id: string; docCode: string; title: string; classification: string }>;
}

const KANBAN_COLUMNS = [
  { key: "assigned", label: "Assigned / Accepted", statuses: ["draft", "assigned", "accepted"] },
  { key: "in_progress", label: "In Progress", statuses: ["in_progress"] },
  {
    key: "waiting",
    label: "Waiting / Blocked",
    statuses: ["awaiting_information", "awaiting_external_response", "blocked", "revision_required"],
  },
  { key: "review", label: "Submitted for Review", statuses: ["submitted_for_review"] },
  { key: "overdue", label: "Overdue", statuses: ["overdue"] },
  { key: "done", label: "Approved / Completed", statuses: ["approved", "completed"] },
];

export default function TasksPage() {
  const { user, can, refreshUser } = useAuth();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [users, setUsers] = useState<Array<{ id: string; fullName: string; designation: string }>>([]);
  const [resps, setResps] = useState<Array<{ id: string; code: string; title: string }>>([]);
  const [kpis, setKpis] = useState<Array<{ id: string; code: string; title: string }>>([]);
  const [viewMode, setViewMode] = useState<"list" | "kanban" | "calendar">("list");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [drawerError, setDrawerError] = useState("");
  const [commentText, setCommentText] = useState("");
  const [subtaskText, setSubtaskText] = useState("");
  const [approvalRemarks, setApprovalRemarks] = useState("");

  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "Research Grants",
    priority: "medium",
    assignedToId: "",
    accountableManagerId: "",
    responsibilityId: "",
    kpiId: "",
    dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    expectedDeliverable: "",
    completionCriteria: "",
    approvalRequired: true,
    recurrenceRule: "",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [tRes, uRes, rRes, kRes] = await Promise.all([
      fetch(`/api/v1/tasks?status=${statusFilter}`, { cache: "no-store" }),
      fetch("/api/v1/users"),
      fetch("/api/v1/responsibilities"),
      fetch("/api/v1/kpis"),
    ]);
    if (tRes.ok) {
      const d = await tRes.json();
      const list: TaskItem[] = d.tasks || [];
      setTasks(list);
      setSelectedTask((prev) => (prev ? list.find((x) => x.id === prev.id) ?? null : null));
    }
    if (uRes.ok) {
      const d = await uRes.json();
      const list = d.users || [];
      setUsers(list);
      if (list.length > 0) {
        setForm((f) => ({
          ...f,
          assignedToId: f.assignedToId || list[0].id,
          accountableManagerId: f.accountableManagerId || list[0].id,
        }));
      }
    }
    if (rRes.ok) {
      const d = await rRes.json();
      setResps(d.responsibilities || []);
    }
    if (kRes.ok) {
      const d = await kRes.json();
      setKpis(d.kpis || []);
    }
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/v1/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        responsibilityId: form.responsibilityId || null,
        kpiId: form.kpiId || null,
        recurrenceRule: form.recurrenceRule || null,
      }),
    });
    const out = await res.json();
    if (!res.ok) {
      alert(out.error || "Failed to create task");
      return;
    }
    setShowCreate(false);
    setForm((f) => ({ ...f, title: "", description: "", expectedDeliverable: "" }));
    await loadAll();
    await refreshUser();
  };

  const handlePatchTask = async (taskId: string, payload: Record<string, unknown>) => {
    setDrawerError("");
    const res = await fetch(`/api/v1/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const out = await res.json();
    if (!res.ok) {
      setDrawerError(out.error || "Update blocked");
      return false;
    }
    await loadAll();
    await refreshUser();
    return true;
  };

  const handleApproveDecision = async (
    taskId: string,
    decision: "approved" | "revision_required"
  ) => {
    setDrawerError("");
    const res = await fetch(`/api/v1/tasks/${taskId}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        remarks: approvalRemarks || (decision === "approved" ? "Approved" : "Please revise"),
        markCompleted: true,
      }),
    });
    const out = await res.json();
    if (!res.ok) {
      setDrawerError(out.error || "Approval action failed");
      return;
    }
    setApprovalRemarks("");
    await loadAll();
    await refreshUser();
  };

  const handleRunEscalation = async () => {
    const res = await fetch("/api/v1/escalations/run", { method: "POST" });
    const out = await res.json();
    if (res.ok && out.summary) {
      alert(
        `Escalation evaluation done: ${out.summary.evaluatedTasks} checked, ${out.summary.markedOverdue} overdue, ${out.summary.managerEscalations} manager escalations, ${out.summary.directorEscalations} director escalations.`
      );
      await loadAll();
      await refreshUser();
    }
  };

  const exportRows = tasks.map((t) => ({
    TaskCode: t.taskCode,
    Title: t.title,
    Category: t.category,
    Priority: t.priority,
    Status: STATUS_LABELS[t.status] || t.status,
    Assignee: t.assignee?.fullName ?? "",
    Manager: t.accountableManager?.fullName ?? "",
    DueDate: formatPstDate(t.dueDate),
    Progress: `${t.progressPercent}%`,
    ApprovalRequired: t.approvalRequired ? "Yes" : "No",
    Deliverable: t.expectedDeliverable,
    DataOrigin: t.isDemo ? "DEMO" : "PRODUCTION",
  }));

  return (
    <PortalShell
      title="Universal Task Management Engine"
      subtitle="All 13 lifecycle statuses, enforced approval gating, subtasks, evidence attachments, and automated escalations."
      actions={
        <>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white overflow-hidden">
            <button
              onClick={() => setViewMode("list")}
              className={`px-2.5 py-1.5 text-xs flex items-center gap-1 ${
                viewMode === "list" ? "bg-[#0F2744] text-white" : "text-slate-600"
              }`}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
            <button
              onClick={() => setViewMode("kanban")}
              className={`px-2.5 py-1.5 text-xs flex items-center gap-1 ${
                viewMode === "kanban" ? "bg-[#0F2744] text-white" : "text-slate-600"
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" /> Kanban
            </button>
            <button
              onClick={() => setViewMode("calendar")}
              className={`px-2.5 py-1.5 text-xs flex items-center gap-1 ${
                viewMode === "calendar" ? "bg-[#0F2744] text-white" : "text-slate-600"
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" /> Deadlines
            </button>
          </div>
          <button
            onClick={() => exportToCsv("shu-oric-tasks", exportRows)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-700"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            onClick={() => exportToExcel("shu-oric-tasks", "Tasks", exportRows)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-700"
          >
            <Download className="h-3.5 w-3.5" /> Excel
          </button>
          <button
            onClick={() =>
              exportToPdf(
                "shu-oric-tasks",
                "Operational Task Report",
                `Verified database snapshot (${tasks.length} tasks)`,
                ["Code", "Title", "Assignee", "Status", "Priority", "Due Date", "Progress"],
                tasks.map((t) => [
                  t.taskCode,
                  t.title,
                  t.assignee?.fullName ?? "",
                  STATUS_LABELS[t.status] || t.status,
                  t.priority,
                  formatPstDate(t.dueDate),
                  `${t.progressPercent}%`,
                ])
              )
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-700"
          >
            <Download className="h-3.5 w-3.5" /> PDF
          </button>
          {can("tasks", "edit") && (
            <button
              onClick={handleRunEscalation}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
            >
              <ShieldAlert className="h-3.5 w-3.5" /> Escalate
            </button>
          )}
          {can("tasks", "create") && (
            <button
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-semibold"
            >
              <Plus className="h-4 w-4" /> New Task
            </button>
          )}
        </>
      }
    >
      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
        >
          <option value="all">All Statuses</option>
          {TASK_STATUSES.map((st) => (
            <option key={st} value={st}>
              {STATUS_LABELS[st]}
            </option>
          ))}
        </select>
        <span className="text-xs text-slate-500">Showing {tasks.length} tasks</span>
      </div>

      {loading ? (
        <div className="h-48 bg-white rounded-xl border border-slate-200 animate-pulse" />
      ) : viewMode === "list" ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Code</th>
                  <th className="px-4 py-3 font-semibold">Task &amp; Deliverable</th>
                  <th className="px-4 py-3 font-semibold">Owner</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Priority</th>
                  <th className="px-4 py-3 font-semibold">Due Date</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tasks.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-semibold text-[#0D9488] whitespace-nowrap">
                      {t.taskCode}
                      {t.isDemo && (
                        <span className="ml-1.5 text-[9px] px-1 py-0.5 rounded bg-amber-100 text-amber-800">
                          DEMO
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{t.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {t.category} • Deliverable: {t.expectedDeliverable || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                      {t.assignee?.fullName ?? "—"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                          STATUS_COLORS[t.status] || ""
                        }`}
                      >
                        {STATUS_LABELS[t.status] || t.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 uppercase text-[10px] font-bold text-slate-600">
                      {t.priority}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                      {formatPstDate(t.dueDate)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        onClick={() => {
                          setSelectedTask(t);
                          setDrawerError("");
                        }}
                        className="px-2.5 py-1 rounded-md bg-[#0F2744] text-white text-[11px] font-medium hover:bg-[#163861]"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : viewMode === "kanban" ? (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {KANBAN_COLUMNS.map((col) => {
            const colTasks = tasks.filter((t) => col.statuses.includes(t.status));
            return (
              <div
                key={col.key}
                className="bg-slate-100 rounded-xl p-3 border border-slate-200 flex flex-col min-h-[360px]"
              >
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-bold text-[#0F2744]">{col.label}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white text-slate-700 font-semibold">
                    {colTasks.length}
                  </span>
                </div>
                <div className="space-y-2 flex-1">
                  {colTasks.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        setSelectedTask(t);
                        setDrawerError("");
                      }}
                      className="w-full text-left bg-white p-3 rounded-lg border border-slate-200 shadow-xs hover:border-[#0D9488] transition"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] font-bold text-[#0D9488]">
                          {t.taskCode}
                        </span>
                        <span className="text-[9px] uppercase font-bold text-slate-500">
                          {t.priority}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-900 mt-1 line-clamp-2">
                        {t.title}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-1.5">
                        {t.assignee?.fullName} • Due {formatPstDate(t.dueDate)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-[#0F2744] mb-4">
            Chronological Deadlines Schedule (PKT)
          </h3>
          <div className="space-y-2">
            {[...tasks]
              .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
              .map((t) => (
                <div
                  key={t.id}
                  onClick={() => {
                    setSelectedTask(t);
                    setDrawerError("");
                  }}
                  className="p-3 rounded-lg border border-slate-200 hover:border-[#0D9488] cursor-pointer flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="px-2.5 py-1 rounded bg-[#0F2744] text-white text-[11px] font-mono shrink-0">
                      {formatPstDate(t.dueDate)}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {t.taskCode} — {t.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Owner: {t.assignee?.fullName} • Manager: {t.accountableManager?.fullName}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${
                      STATUS_COLORS[t.status] || ""
                    }`}
                  >
                    {STATUS_LABELS[t.status]}
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Task Detail & Approval Drawer */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
          <div className="bg-white w-full max-w-xl h-full overflow-y-auto p-6 shadow-2xl flex flex-col gap-4">
            <div className="flex items-start justify-between border-b pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#0D9488]">
                    {selectedTask.taskCode}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                      STATUS_COLORS[selectedTask.status] || ""
                    }`}
                  >
                    {STATUS_LABELS[selectedTask.status]}
                  </span>
                </div>
                <h2 className="text-base font-bold text-[#0F2744] mt-1">{selectedTask.title}</h2>
              </div>
              <button
                onClick={() => setSelectedTask(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {drawerError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{drawerError}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div>
                <span className="text-slate-400">Assigned To:</span>{" "}
                <strong>{selectedTask.assignee?.fullName}</strong>
              </div>
              <div>
                <span className="text-slate-400">Accountable Manager:</span>{" "}
                <strong>{selectedTask.accountableManager?.fullName}</strong>
              </div>
              <div>
                <span className="text-slate-400">Due Date:</span>{" "}
                <strong>{formatPstDate(selectedTask.dueDate)}</strong>
              </div>
              <div>
                <span className="text-slate-400">Approval Required:</span>{" "}
                <strong>{selectedTask.approvalRequired ? "Yes (Enforced)" : "No"}</strong>
              </div>
              <div className="col-span-2">
                <span className="text-slate-400">Expected Deliverable:</span>{" "}
                <strong>{selectedTask.expectedDeliverable || "—"}</strong>
              </div>
            </div>

            {/* Status & Completion Evidence Controls */}
            {can("tasks", "edit") && (
              <div className="space-y-3 border border-slate-200 rounded-lg p-3.5">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="font-semibold text-slate-700">Status</label>
                    <select
                      value={selectedTask.status}
                      onChange={(e) =>
                        handlePatchTask(selectedTask.id, { status: e.target.value })
                      }
                      className="mt-1 w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    >
                      {TASK_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">
                      Progress ({selectedTask.progressPercent}%)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={selectedTask.progressPercent}
                      onChange={(e) =>
                        handlePatchTask(selectedTask.id, {
                          progressPercent: Number(e.target.value),
                        })
                      }
                      className="mt-2 w-full accent-[#0D9488]"
                    />
                  </div>
                </div>

                <div className="text-xs">
                  <label className="font-semibold text-slate-700">
                    Completion Evidence / Deliverable Notes
                  </label>
                  <textarea
                    rows={2}
                    defaultValue={selectedTask.completionEvidence}
                    onBlur={(e) => {
                      if (e.target.value !== selectedTask.completionEvidence) {
                        handlePatchTask(selectedTask.id, { completionEvidence: e.target.value });
                      }
                    }}
                    placeholder="Summarize submitted deliverable or reference uploaded document code..."
                    className="mt-1 w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            )}

            {/* Authorized Approval Box */}
            {selectedTask.approvalRequired &&
              can("tasks", "approve") &&
              !["completed", "cancelled"].includes(selectedTask.status) && (
                <div className="border border-indigo-200 bg-indigo-50/60 rounded-lg p-3.5 space-y-2">
                  <div className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" /> Authorized Approval Decision
                  </div>
                  <input
                    value={approvalRemarks}
                    onChange={(e) => setApprovalRemarks(e.target.value)}
                    placeholder="Approval or revision remarks..."
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-indigo-200 rounded-lg"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleApproveDecision(selectedTask.id, "approved")}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      Approve &amp; Complete
                    </button>
                    <button
                      onClick={() => handleApproveDecision(selectedTask.id, "revision_required")}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                    >
                      Request Revision
                    </button>
                  </div>
                </div>
              )}

            {/* Linked Documents */}
            <div className="text-xs">
              <div className="font-bold text-[#0F2744] mb-1.5 flex items-center gap-1.5">
                <Paperclip className="h-3.5 w-3.5" /> Linked Evidence Documents (
                {selectedTask.linkedDocuments.length})
              </div>
              {selectedTask.linkedDocuments.length === 0 ? (
                <p className="text-slate-500">No files attached yet (upload via Documents page).</p>
              ) : (
                <div className="space-y-1">
                  {selectedTask.linkedDocuments.map((d) => (
                    <a
                      key={d.id}
                      href={`/api/v1/documents/${d.id}/download`}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded bg-slate-50 border border-slate-200 hover:border-[#0D9488]"
                    >
                      <span className="font-medium text-slate-800">
                        {d.docCode} — {d.title}
                      </span>
                      <span className="text-[10px] uppercase text-[#0D9488] font-semibold">
                        Download
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </div>

            {/* Subtasks */}
            <div className="text-xs">
              <div className="font-bold text-[#0F2744] mb-1.5">
                Subtasks ({selectedTask.subtasks.length})
              </div>
              <div className="space-y-1 mb-2">
                {selectedTask.subtasks.map((s) => (
                  <label
                    key={s.id}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded bg-slate-50 border border-slate-100 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={s.isDone}
                      onChange={() =>
                        handlePatchTask(selectedTask.id, { toggleSubtaskId: s.id })
                      }
                      className="accent-[#0D9488]"
                    />
                    <span className={s.isDone ? "line-through text-slate-400" : "text-slate-800"}>
                      {s.title}
                    </span>
                  </label>
                ))}
              </div>
              {can("tasks", "edit") && (
                <div className="flex gap-2">
                  <input
                    value={subtaskText}
                    onChange={(e) => setSubtaskText(e.target.value)}
                    placeholder="Add subtask..."
                    className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                  <button
                    onClick={async () => {
                      if (!subtaskText.trim()) return;
                      await handlePatchTask(selectedTask.id, { newSubtaskTitle: subtaskText });
                      setSubtaskText("");
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-semibold"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>

            {/* Comments */}
            <div className="text-xs">
              <div className="font-bold text-[#0F2744] mb-1.5 flex items-center gap-1.5">
                <MessageSquare className="h-3.5 w-3.5" /> Activity &amp; Comments
              </div>
              <div className="space-y-1.5 mb-2 max-h-40 overflow-y-auto">
                {selectedTask.comments.map((c) => (
                  <div key={c.id} className="p-2 rounded bg-slate-50 border border-slate-100">
                    <div className="font-semibold text-slate-800">{c.authorName}</div>
                    <div className="text-slate-600 mt-0.5">{c.body}</div>
                  </div>
                ))}
              </div>
              {can("tasks", "edit") && (
                <div className="flex gap-2">
                  <input
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Add update comment..."
                    className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                  <button
                    onClick={async () => {
                      if (!commentText.trim()) return;
                      await handlePatchTask(selectedTask.id, { commentBody: commentText });
                      setCommentText("");
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white font-semibold"
                  >
                    Post
                  </button>
                </div>
              )}
            </div>

            {/* Approval History */}
            {selectedTask.approvals.length > 0 && (
              <div className="text-xs border-t pt-3">
                <div className="font-bold text-[#0F2744] mb-1.5">Approval Audit History</div>
                {selectedTask.approvals.map((a) => (
                  <div key={a.id} className="text-[11px] text-slate-600 mb-1">
                    <strong>{a.reviewerName}</strong> marked{" "}
                    <span className="uppercase font-semibold text-[#0D9488]">{a.decision}</span> —{" "}
                    {a.remarks}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Task Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateTask}
            className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-base font-bold text-[#0F2744]">Create Operational Task</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-xs text-slate-500">
                Close
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700">Task Title *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Assigned Person *</label>
                <select
                  required
                  value={form.assignedToId}
                  onChange={(e) => setForm({ ...form, assignedToId: e.target.value })}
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
                <label className="font-semibold text-slate-700">Accountable Manager *</label>
                <select
                  required
                  value={form.accountableManagerId}
                  onChange={(e) => setForm({ ...form, accountableManagerId: e.target.value })}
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
                <label className="font-semibold text-slate-700">Parent Responsibility</label>
                <select
                  value={form.responsibilityId}
                  onChange={(e) => setForm({ ...form, responsibilityId: e.target.value })}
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
                <label className="font-semibold text-slate-700">Linked KPI</label>
                <select
                  value={form.kpiId}
                  onChange={(e) => setForm({ ...form, kpiId: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                >
                  <option value="">None</option>
                  {kpis.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.code} — {k.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Priority</label>
                <select
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                >
                  {TASK_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Due Date *</label>
                <input
                  type="date"
                  required
                  value={form.dueDate}
                  onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700">Expected Deliverable *</label>
                <input
                  required
                  value={form.expectedDeliverable}
                  onChange={(e) => setForm({ ...form, expectedDeliverable: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2 flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.approvalRequired}
                  onChange={(e) => setForm({ ...form, approvalRequired: e.target.checked })}
                  className="accent-[#0D9488]"
                />
                <span className="font-medium text-slate-700">
                  Require authorized manager approval before task can be marked Completed
                </span>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0F2744] text-white text-xs font-semibold"
              >
                Create Task (Logged by {user?.fullName})
              </button>
            </div>
          </form>
        </div>
      )}
    </PortalShell>
  );
}
