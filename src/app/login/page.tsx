"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, KeyRound, Lock, Mail, AlertCircle, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

const DEMO_ACCOUNTS = [
  { name: "Mr. Azhar Rizvi", role: "Director ORIC", email: "azhar.rizvi@shu.edu.pk" },
  { name: "Dr. Rehan Butt", role: "Manager BIC", email: "rehan.butt@shu.edu.pk" },
  { name: "Ms. Sadaf Rizvi", role: "Manager Research & Admin", email: "sadaf.rizvi@shu.edu.pk" },
  { name: "Huriam Naeem", role: "Research Officer", email: "huriam.naeem@shu.edu.pk" },
  { name: "Demo Industry Liaison", role: "External Partner (Shared Only)", email: "partner.demo@example-industry.pk" },
  { name: "OMPS System Admin", role: "System Administrator", email: "admin@shu.edu.pk" },
];

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [email, setEmail] = useState("azhar.rizvi@shu.edu.pk");
  const [password, setPassword] = useState("ORIC@2026!");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Password reset state
  const [resetMode, setResetMode] = useState(false);
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [tokenIssued, setTokenIssued] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed");
        return;
      }
      await refreshUser();
      router.replace("/");
    } catch {
      setError("Network error while signing in");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestReset = async () => {
    setError("");
    setInfo("");
    const res = await fetch("/api/v1/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "request", email }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Reset request failed");
      return;
    }
    setTokenIssued(true);
    if (data.devResetToken) {
      setResetToken(data.devResetToken);
    }
    setInfo(data.message);
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    const res = await fetch("/api/v1/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "confirm", email, token: resetToken, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Password reset failed");
      return;
    }
    setInfo("Password updated. You can now sign in with your new password.");
    setPassword(newPassword);
    setResetMode(false);
    setTokenIssued(false);
  };

  return (
    <div className="min-h-screen bg-[#0F2744] flex items-center justify-center p-4">
      <div className="max-w-4xl w-full grid grid-cols-1 md:grid-cols-2 bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Brand Panel */}
        <div className="bg-gradient-to-br from-[#0F2744] via-[#13335A] to-[#0D9488] p-8 text-white flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold mb-6">
              <ShieldCheck className="h-4 w-4 text-teal-300" />
              Salim Habib University • Karachi
            </div>
            <h1 className="text-2xl font-bold leading-tight">
              ORIC Management &amp; Performance System (OMPS)
            </h1>
            <p className="mt-3 text-sm text-slate-200 leading-relaxed">
              Centralized institutional platform digitizing strategic planning, research management,
              business incubation, IP governance, SOP workflows, and outcome-driven KPI monitoring.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-white/15">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-200 mb-2">
              Quick-Fill Demo Staff Profiles (Password: ORIC@2026!)
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword("ORIC@2026!");
                    setResetMode(false);
                    setError("");
                  }}
                  className="text-left px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition flex items-center justify-between text-xs"
                >
                  <span className="font-medium truncate">{acc.name}</span>
                  <span className="text-[10px] text-teal-200 shrink-0 ml-2">{acc.role}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Auth Form Panel */}
        <div className="p-8 flex flex-col justify-center">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-[#0F2744]">
              {resetMode ? "Reset Account Password" : "Sign In to OMPS"}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {resetMode
                ? "Request a reset token and set a new password."
                : "Role-based access enforced server-side • PKT (UTC+5)"}
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="mb-4 p-3 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 text-xs flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{info}</span>
            </div>
          )}

          {!resetMode ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Institutional Email
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-lg bg-[#0F2744] hover:bg-[#163861] text-white text-sm font-semibold transition disabled:opacity-60"
              >
                {submitting ? "Authenticating..." : "Sign In"}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setResetMode(true);
                    setError("");
                    setInfo("");
                  }}
                  className="text-xs text-[#0D9488] hover:underline font-medium inline-flex items-center gap-1"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Forgot / Reset Password
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleConfirmReset} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Account Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              {!tokenIssued ? (
                <button
                  type="button"
                  onClick={handleRequestReset}
                  className="w-full py-2.5 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white text-sm font-semibold"
                >
                  Generate Reset Token
                </button>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Reset Token
                    </label>
                    <input
                      type="text"
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      New Password (min 8 characters)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-lg bg-[#0F2744] text-white text-sm font-semibold"
                  >
                    Confirm Password Reset
                  </button>
                </>
              )}
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setResetMode(false)}
                  className="text-xs text-slate-500 hover:underline"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
