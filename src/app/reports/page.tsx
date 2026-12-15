"use client";

import React, { useState } from "react";
import { FileBarChart2, Download } from "lucide-react";
import { PortalShell } from "@/components/PortalShell";
import { exportToCsv, exportToExcel, exportToPdf } from "@/lib/export";
import { formatPstDate, STATUS_LABELS } from "@/lib/format";

export default function ReportsPage() {
  const [busy, setBusy] = useState("");

  const runReport = async (
    reportKey: "tasks" | "responsibilities" | "kpis" | "audit",
    format: "csv" | "excel" | "pdf"
  ) => {
    setBusy(`Generating ${reportKey} (${format.toUpperCase()})...`);
    try {
      if (reportKey === "tasks") {
        const res = await fetch("/api/v1/tasks");
        const { tasks } = await res.json();
        const rows = (tasks || []).map((t: Record<string, unknown>) => ({
          Code: t.taskCode,
          Title: t.title,
          Category: t.category,
          Status: STATUS_LABELS[String(t.status)] || t.status,
          Priority: t.priority,
          DueDate: formatPstDate(String(t.dueDate)),
          Progress: `${t.progressPercent}%`,
          Origin: t.isDemo ? "DEMO" : "PRODUCTION",
        }));
        if (format === "csv") exportToCsv("oric-operational-tasks", rows);
        if (format === "excel") exportToExcel("oric-operational-tasks", "Tasks", rows);
        if (format === "pdf") {
          exportToPdf(
            "oric-operational-tasks",
            "Daily / Weekly Operational Task Report",
            `Verified database snapshot (${rows.length} tasks)`,
            ["Code", "Title", "Category", "Status", "Priority", "Due Date", "Progress"],
            rows.map((r: Record<string, string>) => [
              r.Code,
              r.Title,
              r.Category,
              r.Status,
              r.Priority,
              r.DueDate,
              r.Progress,
            ])
          );
        }
      } else if (reportKey === "responsibilities") {
        const res = await fetch("/api/v1/responsibilities");
        const { responsibilities } = await res.json();
        const rows = (responsibilities || []).map((r: Record<string, unknown>) => ({
          Code: r.code,
          Title: r.title,
          Category: r.functionalCategory,
          Module: r.moduleKey,
          Frequency: r.reportingFrequency,
          TargetDays: r.targetCompletionDays,
          Tasks: r.linkedTasksCount,
          KPIs: r.linkedKpisCount,
        }));
        if (format === "csv") exportToCsv("oric-responsibility-matrix", rows);
        if (format === "excel") exportToExcel("oric-responsibility-matrix", "Responsibilities", rows);
        if (format === "pdf") {
          exportToPdf(
            "oric-responsibility-matrix",
            "ORIC Responsibility-to-System Matrix",
            `Verified database snapshot (${rows.length} responsibilities)`,
            ["Code", "Title", "Category", "Module", "Frequency", "Target Days", "Tasks", "KPIs"],
            rows.map((r: Record<string, string | number>) => [
              r.Code,
              r.Title,
              r.Category,
              r.Module,
              r.Frequency,
              r.TargetDays,
              r.Tasks,
              r.KPIs,
            ])
          );
        }
      } else if (reportKey === "kpis") {
        const res = await fetch("/api/v1/kpis");
        const { kpis } = await res.json();
        const rows = (kpis || []).map((k: Record<string, unknown>) => ({
          Code: k.code,
          Title: k.title,
          Staff: (k.responsibleUser as { fullName?: string } | null)?.fullName ?? "",
          AnnualTarget: k.annualTarget,
          VerifiedActual: k.actualAchievement,
          Unit: k.unit,
          Progress: `${k.progressPercent}%`,
          Approval: k.approvalStatus,
        }));
        if (format === "csv") exportToCsv("oric-kpi-performance", rows);
        if (format === "excel") exportToExcel("oric-kpi-performance", "KPIs", rows);
        if (format === "pdf") {
          exportToPdf(
            "oric-kpi-performance",
            "Monthly / Quarterly ORIC Performance Report",
            `Verified KPI records (${rows.length} KPIs)`,
            ["Code", "KPI", "Staff", "Annual Target", "Verified Actual", "Progress", "Status"],
            rows.map((r: Record<string, string>) => [
              r.Code,
              r.Title,
              r.Staff,
              `${r.AnnualTarget} ${r.Unit}`,
              `${r.VerifiedActual} ${r.Unit}`,
              r.Progress,
              r.Approval,
            ])
          );
        }
      } else if (reportKey === "audit") {
        const res = await fetch("/api/v1/audit");
        if (!res.ok) {
          alert("Forbidden: Audit report requires audit:view permission.");
          return;
        }
        const { logs } = await res.json();
        const rows = (logs || []).map((l: Record<string, unknown>) => ({
          Timestamp: formatPstDate(String(l.createdAt)),
          Actor: l.actorEmail,
          Action: l.action,
          Entity: l.entityType,
          Summary: l.summary,
        }));
        if (format === "csv") exportToCsv("oric-audit-trail", rows);
        if (format === "excel") exportToExcel("oric-audit-trail", "AuditTrail", rows);
        if (format === "pdf") {
          exportToPdf(
            "oric-audit-trail",
            "Governance & Audit Trail Report",
            `Immutable audit log export (${rows.length} entries)`,
            ["Date", "Actor", "Action", "Entity", "Summary"],
            rows.map((r: Record<string, string>) => [
              r.Timestamp,
              r.Actor,
              r.Action,
              r.Entity,
              r.Summary,
            ])
          );
        }
      }
    } finally {
      setBusy("");
    }
  };

  const CARDS: Array<{
    key: "tasks" | "responsibilities" | "kpis" | "audit";
    title: string;
    desc: string;
  }> = [
    {
      key: "tasks",
      title: "Daily & Weekly Operational Task Report",
      desc: "All authorized tasks with statuses, owners, deliverables, deadlines, and DEMO/PRODUCTION tagging.",
    },
    {
      key: "responsibilities",
      title: "Responsibility-to-System Governance Matrix",
      desc: "Complete mapping of ORIC job responsibilities to modules, SOP workflows, tasks, and KPIs.",
    },
    {
      key: "kpis",
      title: "Monthly / Quarterly ORIC KPI Performance Report",
      desc: "Verified KPI achievements, targets, weights, and approval statuses for Vice Chancellor & Director review.",
    },
    {
      key: "audit",
      title: "Security & Audit Governance Trail",
      desc: "Immutable record of approvals, document access, logins, and configuration changes.",
    },
  ];

  return (
    <PortalShell
      title="Executive Reporting Center"
      subtitle="All downloadable PDF, Excel, and CSV reports are generated directly from verified PostgreSQL records."
    >
      {busy && (
        <div className="mb-4 px-4 py-2 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-xs font-medium">
          {busy}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {CARDS.map((card) => (
          <div key={card.key} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center gap-2 text-[#0F2744] font-bold text-sm">
              <FileBarChart2 className="h-4 w-4 text-[#0D9488]" />
              {card.title}
            </div>
            <p className="text-xs text-slate-600 mt-1.5">{card.desc}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                onClick={() => runReport(card.key, "pdf")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F2744] hover:bg-[#163861] text-white text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" /> Download PDF
              </button>
              <button
                onClick={() => runReport(card.key, "excel")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" /> Download Excel
              </button>
              <button
                onClick={() => runReport(card.key, "csv")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" /> Download CSV
              </button>
            </div>
          </div>
        ))}
      </div>
    </PortalShell>
  );
}
