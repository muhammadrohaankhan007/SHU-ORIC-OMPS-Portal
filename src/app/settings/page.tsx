"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Users, Shield, Sliders, History, Plus } from "lucide-react";
import { PortalShell } from "@/components/PortalShell";
import { useAuth } from "@/components/AuthProvider";
import { formatPstDateTime } from "@/lib/format";

export default function SettingsPage() {
  const { can } = useAuth();
  const [tab, setTab] = useState<"users" | "roles" | "escalation" | "audit">("users");
  const [users, setUsers] = useState<Array<{
    id: string;
    fullName: string;
    email: string;
    designation: string;
    roleName: string;
    roleSlug: string;
    isExternal: boolean;
    isActive: boolean;
  }>>([]);
  const [roles, setRoles] = useState<Array<{
    id: string;
    slug: string;
    name: string;
    description: string;
    isExternal: boolean;
    permissions: Array<{ permissionId: string; module: string; action: string; scope: string }>;
  }>>([]);
  const [institution, setInstitution] = useState<{
    name: string;
    shortName: string;
    city: string;
    timezone: string;
    currency: string;
    primaryColor: string;
    accentColor: string;
  } | null>(null);
  const [escRule, setEscRule] = useState<{
    id: string;
    name: string;
    daysBeforeDueNotifyOwner: number;
    notifyOnDueDate: boolean;
    daysOverdueNotifyManager: number;
    daysOverdueNotifyDirector: number;
  } | null>(null);
  const [auditLogs, setAuditLogs] = useState<Array<{
    id: string;
    actorEmail: string;
    action: string;
    entityType: string;
    summary: string;
    createdAt: string;
  }>>([]);

  const [showNewUser, setShowNewUser] = useState(false);
  const [newUser, setNewUser] = useState({
    fullName: "",
    email: "",
    password: "ChangeMe@2026!",
    roleId: "",
    designation: "",
  });

  const loadAll = useCallback(async () => {
    const [uRes, rRes, sRes, aRes] = await Promise.all([
      fetch("/api/v1/users"),
      fetch("/api/v1/roles"),
      fetch("/api/v1/settings"),
      fetch("/api/v1/audit"),
    ]);
    if (uRes.ok) {
      const d = await uRes.json();
      setUsers(d.users || []);
    }
    if (rRes.ok) {
      const d = await rRes.json();
      setRoles(d.roles || []);
      if (d.roles?.length > 0) {
        setNewUser((nu) => ({ ...nu, roleId: nu.roleId || d.roles[0].id }));
      }
    }
    if (sRes.ok) {
      const d = await sRes.json();
      setInstitution(d.institution || null);
      if (d.escalationRules?.length > 0) {
        setEscRule(d.escalationRules[0]);
      }
    }
    if (aRes.ok) {
      const d = await aRes.json();
      setAuditLogs(d.logs || []);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/v1/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newUser),
    });
    const out = await res.json();
    if (!res.ok) {
      alert(out.error || "Failed to create user");
      return;
    }
    setShowNewUser(false);
    setNewUser((u) => ({ ...u, fullName: "", email: "", designation: "" }));
    await loadAll();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/v1/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        institution: institution ?? undefined,
        escalationRule: escRule ?? undefined,
      }),
    });
    const out = await res.json();
    if (!res.ok) {
      alert(out.error || "Could not save settings");
      return;
    }
    alert("Institutional & escalation settings saved to database.");
    await loadAll();
  };

  return (
    <PortalShell
      title="Settings, RBAC & Governance"
      subtitle="Zero hardcoded permissions, targets, or escalation rules — configure users, roles, thresholds, and institutional branding."
    >
      <div className="flex flex-wrap gap-2 mb-5">
        {[
          { id: "users", label: "Users & Staff", icon: Users },
          { id: "roles", label: "Role-Permission Matrix", icon: Shield },
          { id: "escalation", label: "Branding & Escalation Rules", icon: Sliders },
          { id: "audit", label: "Audit Trail", icon: History },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border ${
                tab === t.id
                  ? "bg-[#0F2744] text-white border-[#0F2744]"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === "users" && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0F2744]">
              Registered Institutional &amp; External Users ({users.length})
            </h2>
            {can("users", "create") && (
              <button
                onClick={() => setShowNewUser(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" /> Add User
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Full Name</th>
                  <th className="px-4 py-2.5 font-semibold">Email</th>
                  <th className="px-4 py-2.5 font-semibold">Designation</th>
                  <th className="px-4 py-2.5 font-semibold">Role</th>
                  <th className="px-4 py-2.5 font-semibold">Type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{u.fullName}</td>
                    <td className="px-4 py-2.5 text-slate-600">{u.email}</td>
                    <td className="px-4 py-2.5 text-slate-600">{u.designation}</td>
                    <td className="px-4 py-2.5 font-medium text-[#0D9488]">{u.roleName}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          u.isExternal
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {u.isExternal ? "External (Shared Only)" : "Internal"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "roles" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {roles.map((r) => (
            <div key={r.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0F2744]">{r.name}</h3>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                  {r.slug}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1">{r.description}</p>
              <div className="mt-3 flex flex-wrap gap-1">
                {r.permissions.slice(0, 14).map((p, idx) => (
                  <span
                    key={idx}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200"
                  >
                    {p.module}:{p.action} ({p.scope})
                  </span>
                ))}
                {r.permissions.length > 14 && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                    +{r.permissions.length - 14} more
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "escalation" && institution && escRule && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm max-w-2xl space-y-5 text-xs"
        >
          <div>
            <h3 className="text-sm font-bold text-[#0F2744] mb-3">
              Institutional Branding &amp; Localization (Multi-University Ready)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold">Institution Name</label>
                <input
                  value={institution.name}
                  onChange={(e) => setInstitution({ ...institution, name: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold">Short Name</label>
                <input
                  value={institution.shortName}
                  onChange={(e) => setInstitution({ ...institution, shortName: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold">Default Timezone</label>
                <input
                  value={institution.timezone}
                  onChange={(e) => setInstitution({ ...institution, timezone: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold">Default Currency</label>
                <input
                  value={institution.currency}
                  onChange={(e) => setInstitution({ ...institution, currency: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="border-t pt-4">
            <h3 className="text-sm font-bold text-[#0F2744] mb-3">
              Configurable Escalation Thresholds ({escRule.name})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="font-semibold">Notify Owner (Days Before Due)</label>
                <input
                  type="number"
                  min={0}
                  value={escRule.daysBeforeDueNotifyOwner}
                  onChange={(e) =>
                    setEscRule({ ...escRule, daysBeforeDueNotifyOwner: Number(e.target.value) })
                  }
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold">Escalate Manager (Days Overdue)</label>
                <input
                  type="number"
                  min={1}
                  value={escRule.daysOverdueNotifyManager}
                  onChange={(e) =>
                    setEscRule({ ...escRule, daysOverdueNotifyManager: Number(e.target.value) })
                  }
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold">Escalate Director (Days Overdue)</label>
                <input
                  type="number"
                  min={1}
                  value={escRule.daysOverdueNotifyDirector}
                  onChange={(e) =>
                    setEscRule({ ...escRule, daysOverdueNotifyDirector: Number(e.target.value) })
                  }
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          {can("settings", "configure") && (
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#0F2744] hover:bg-[#163861] text-white font-semibold"
            >
              Save Configuration
            </button>
          )}
        </form>
      )}

      {tab === "audit" && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Timestamp (PKT)</th>
                  <th className="px-4 py-2.5 font-semibold">Actor</th>
                  <th className="px-4 py-2.5 font-semibold">Action</th>
                  <th className="px-4 py-2.5 font-semibold">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap text-slate-500">
                      {formatPstDateTime(l.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{l.actorEmail}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-[#0D9488]">{l.action}</td>
                    <td className="px-4 py-2.5 text-slate-800">{l.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showNewUser && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateUser}
            className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl space-y-3 text-xs"
          >
            <h3 className="text-base font-bold text-[#0F2744]">Add New OMPS User</h3>
            <div>
              <label className="font-semibold">Full Name *</label>
              <input
                required
                value={newUser.fullName}
                onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="font-semibold">Email *</label>
              <input
                type="email"
                required
                value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="font-semibold">Initial Password (min 8 chars) *</label>
              <input
                type="password"
                required
                minLength={8}
                value={newUser.password}
                onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="font-semibold">Designation</label>
              <input
                value={newUser.designation}
                onChange={(e) => setNewUser({ ...newUser, designation: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="font-semibold">Assigned Role *</label>
              <select
                required
                value={newUser.roleId}
                onChange={(e) => setNewUser({ ...newUser, roleId: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                onClick={() => setShowNewUser(false)}
                className="px-4 py-2 rounded-lg border border-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0D9488] text-white font-semibold"
              >
                Create User
              </button>
            </div>
          </form>
        </div>
      )}
    </PortalShell>
  );
}
