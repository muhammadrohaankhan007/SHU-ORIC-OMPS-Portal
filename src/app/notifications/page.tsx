"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Bell, CheckCheck, ShieldAlert } from "lucide-react";
import { PortalShell } from "@/components/PortalShell";
import { useAuth } from "@/components/AuthProvider";
import { formatPstDateTime } from "@/lib/format";

interface NotifRow {
  id: string;
  type: string;
  severity: string;
  title: string;
  message: string;
  linkUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

export default function NotificationsPage() {
  const { can, refreshUser } = useAuth();
  const [items, setItems] = useState<NotifRow[]>([]);

  const loadNotifs = useCallback(async () => {
    const res = await fetch("/api/v1/notifications", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setItems(d.notifications || []);
    }
  }, []);

  useEffect(() => {
    loadNotifs();
  }, [loadNotifs]);

  const markAllRead = async () => {
    await fetch("/api/v1/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    await loadNotifs();
    await refreshUser();
  };

  const markRead = async (id: string) => {
    await fetch("/api/v1/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await loadNotifs();
    await refreshUser();
  };

  const triggerEscalation = async () => {
    const res = await fetch("/api/v1/escalations/run", { method: "POST" });
    if (res.ok) {
      await loadNotifs();
      await refreshUser();
    }
  };

  return (
    <PortalShell
      title="Notifications & Escalations"
      subtitle="Task assignments, pending approvals, approaching deadlines, and automated overdue escalations."
      actions={
        <>
          {can("tasks", "edit") && (
            <button
              onClick={triggerEscalation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold"
            >
              <ShieldAlert className="h-3.5 w-3.5" /> Evaluate Escalation Rules
            </button>
          )}
          <button
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F2744] text-white text-xs font-semibold"
          >
            <CheckCheck className="h-3.5 w-3.5" /> Mark All Read
          </button>
        </>
      }
    >
      <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 shadow-sm">
        {items.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">No notifications yet.</div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                n.isRead ? "bg-white" : "bg-teal-50/40"
              }`}
            >
              <div className="flex items-start gap-3">
                <Bell
                  className={`h-4 w-4 mt-0.5 shrink-0 ${
                    n.severity === "critical"
                      ? "text-red-600"
                      : n.severity === "warning"
                      ? "text-amber-600"
                      : "text-[#0D9488]"
                  }`}
                />
                <div>
                  <div className="text-xs font-bold text-slate-900">{n.title}</div>
                  <div className="text-xs text-slate-600 mt-0.5">{n.message}</div>
                  <div className="text-[10px] text-slate-400 mt-1">
                    {formatPstDateTime(n.createdAt)} • {n.type}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {n.linkUrl && (
                  <Link
                    href={n.linkUrl}
                    className="px-2.5 py-1 rounded border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Open
                  </Link>
                )}
                {!n.isRead && (
                  <button
                    onClick={() => markRead(n.id)}
                    className="px-2.5 py-1 rounded bg-[#0D9488] text-white text-[11px] font-medium"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </PortalShell>
  );
}
