"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { PortalShell } from "@/components/PortalShell";
import { useAuth } from "@/components/AuthProvider";
import { formatPstDate, STATUS_COLORS, STATUS_LABELS } from "@/lib/format";

export default function MyWorkspacePage() {
  const { user } = useAuth();
  const [myTasks, setMyTasks] = useState<Array<{
    id: string;
    taskCode: string;
    title: string;
    status: string;
    priority: string;
    dueDate: string;
    progressPercent: number;
    expectedDeliverable: string;
    isDemo: boolean;
  }>>([]);
  const [myKpis, setMyKpis] = useState<Array<{
    id: string;
    code: string;
    title: string;
    annualTarget: string;
    actualAchievement: string;
    unit: string;
    progressPercent: number;
  }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      fetch(`/api/v1/tasks?assigneeId=${user.id}`).then((r) => (r.ok ? r.json() : { tasks: [] })),
      fetch("/api/v1/kpis").then((r) => (r.ok ? r.json() : { kpis: [] })),
    ]).then(([tData, kData]) => {
      setMyTasks(tData.tasks || []);
      setMyKpis((kData.kpis || []).filter((k: { responsibleUserId: string }) => k.responsibleUserId === user.id));
      setLoading(false);
    });
  }, [user]);

  return (
    <PortalShell
      title="My Workspace"
      subtitle={`Personalized daily execution hub for ${user?.fullName || ""} (${user?.designation || user?.roleName || ""})`}
    >
      {loading ? (
        <div className="h-40 bg-white rounded-xl border border-slate-200 animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0F2744]">
                My Assigned Tasks ({myTasks.length})
              </h2>
              <Link href="/tasks" className="text-xs text-[#0D9488] font-medium hover:underline">
                Open Task Engine
              </Link>
            </div>
            <div className="divide-y divide-slate-100">
              {myTasks.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No tasks currently assigned directly to you.
                </div>
              ) : (
                myTasks.map((t) => (
                  <div key={t.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#0D9488]">
                          {t.taskCode}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${
                            STATUS_COLORS[t.status] || ""
                          }`}
                        >
                          {STATUS_LABELS[t.status] || t.status}
                        </span>
                        {t.isDemo && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                            DEMO
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-slate-900 mt-1">{t.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Deliverable: {t.expectedDeliverable || "—"} • Due {formatPstDate(t.dueDate)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-bold text-[#0F2744]">{t.progressPercent}%</div>
                      <Link
                        href="/tasks"
                        className="text-[11px] text-[#0D9488] hover:underline font-medium"
                      >
                        Update
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0F2744]">My KPIs ({myKpis.length})</h2>
              <Link href="/kpis" className="text-xs text-[#0D9488] font-medium hover:underline">
                Manage KPIs
              </Link>
            </div>
            <div className="p-4 space-y-3">
              {myKpis.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-4">
                  No KPIs assigned to your profile.
                </div>
              ) : (
                myKpis.map((k) => (
                  <div key={k.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono font-semibold text-[#0D9488]">{k.code}</span>
                      <span className="font-bold text-[#0F2744]">{k.progressPercent}%</span>
                    </div>
                    <div className="text-xs font-semibold text-slate-900 mt-1">{k.title}</div>
                    <div className="w-full h-1.5 bg-slate-200 rounded-full mt-2 overflow-hidden">
                      <div
                        className="h-full bg-[#0D9488]"
                        style={{ width: `${k.progressPercent}%` }}
                      />
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1">
                      Verified: {k.actualAchievement} / {k.annualTarget} {k.unit}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
