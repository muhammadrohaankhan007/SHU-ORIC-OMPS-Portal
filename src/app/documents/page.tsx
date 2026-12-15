"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Upload, Download, Lock, FileText } from "lucide-react";
import { PortalShell } from "@/components/PortalShell";
import { useAuth } from "@/components/AuthProvider";
import { formatPstDateTime } from "@/lib/format";

interface DocItem {
  id: string;
  docCode: string;
  title: string;
  description: string;
  category: string;
  classification: string;
  currentVersion: number;
  uploadedByName: string;
  isDemo: boolean;
  createdAt: string;
  versions: Array<{
    id: string;
    versionNumber: number;
    fileName: string;
    sizeBytes: number;
    sha256: string;
  }>;
}

export default function DocumentsPage() {
  const { can } = useAuth();
  const [docs, setDocs] = useState<DocItem[]>([]);
  const [tasks, setTasks] = useState<Array<{ id: string; taskCode: string; title: string }>>([]);
  const [showUpload, setShowUpload] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Evidence");
  const [classification, setClassification] = useState("internal");
  const [linkedTaskId, setLinkedTaskId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const loadDocs = useCallback(async () => {
    const [dRes, tRes] = await Promise.all([
      fetch("/api/v1/documents", { cache: "no-store" }),
      fetch("/api/v1/tasks"),
    ]);
    if (dRes.ok) {
      const d = await dRes.json();
      setDocs(d.documents || []);
    }
    if (tRes.ok) {
      const t = await tRes.json();
      setTasks(t.tasks || []);
    }
  }, []);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("title", title);
      fd.append("description", description);
      fd.append("category", category);
      fd.append("classification", classification);
      if (linkedTaskId) {
        fd.append("linkedEntityType", "task");
        fd.append("linkedEntityId", linkedTaskId);
      }
      const res = await fetch("/api/v1/documents", { method: "POST", body: fd });
      const out = await res.json();
      if (!res.ok) {
        alert(out.error || "Upload failed");
        return;
      }
      setShowUpload(false);
      setTitle("");
      setDescription("");
      setFile(null);
      await loadDocs();
    } finally {
      setUploading(false);
    }
  };

  return (
    <PortalShell
      title="Secure Document & Evidence Repository"
      subtitle="Version-controlled storage with SHA-256 integrity hashes and server-side confidential access enforcement."
      actions={
        can("documents", "create") ? (
          <button
            onClick={() => setShowUpload(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-semibold"
          >
            <Upload className="h-4 w-4" /> Upload Evidence / File
          </button>
        ) : undefined
      }
    >
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Code</th>
                <th className="px-4 py-3 font-semibold">Title &amp; File</th>
                <th className="px-4 py-3 font-semibold">Classification</th>
                <th className="px-4 py-3 font-semibold">Version</th>
                <th className="px-4 py-3 font-semibold">Uploaded By</th>
                <th className="px-4 py-3 font-semibold">Timestamp (PKT)</th>
                <th className="px-4 py-3 font-semibold text-right">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {docs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No authorized documents visible for your account.
                  </td>
                </tr>
              ) : (
                docs.map((doc) => {
                  const latest = doc.versions[0];
                  const isConf =
                    doc.classification === "confidential" || doc.classification === "restricted";
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-semibold text-[#0D9488] whitespace-nowrap">
                        {doc.docCode}
                        {doc.isDemo && (
                          <span className="ml-1.5 text-[9px] px-1 py-0.5 rounded bg-amber-100 text-amber-800">
                            DEMO
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <FileText className="h-3.5 w-3.5 text-slate-400" />
                          {doc.title}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {latest?.fileName} • {latest ? `${Math.max(1, Math.round(latest.sizeBytes / 1024))} KB` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            isConf
                              ? "bg-red-100 text-red-800 border border-red-200"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {isConf && <Lock className="h-3 w-3" />}
                          {doc.classification}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono">v{doc.currentVersion}</td>
                      <td className="px-4 py-3 text-slate-700">{doc.uploadedByName}</td>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                        {formatPstDateTime(doc.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <a
                          href={`/api/v1/documents/${doc.id}/download`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0F2744] text-white text-[11px] font-medium hover:bg-[#163861]"
                        >
                          <Download className="h-3 w-3" /> Download
                        </a>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showUpload && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleUpload}
            className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl space-y-3 text-xs"
          >
            <h3 className="text-base font-bold text-[#0F2744]">Upload Document / Task Evidence</h3>
            <div>
              <label className="font-semibold">Document Title *</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="font-semibold">Description</label>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold">Category</label>
                <input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold">Security Classification</label>
                <select
                  value={classification}
                  onChange={(e) => setClassification(e.target.value)}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
                >
                  <option value="public">Public</option>
                  <option value="internal">Internal (ORIC Staff)</option>
                  <option value="confidential">Confidential (Authorized Only)</option>
                  <option value="restricted">Restricted (Allowlist Only)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="font-semibold">Link to Task (Optional Evidence)</label>
              <select
                value={linkedTaskId}
                onChange={(e) => setLinkedTaskId(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
              >
                <option value="">None</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.taskCode} — {t.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold">Select File (max 15MB) *</label>
              <input
                type="file"
                required
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="mt-1 w-full text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                onClick={() => setShowUpload(false)}
                className="px-4 py-2 rounded-lg border border-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploading}
                className="px-4 py-2 rounded-lg bg-[#0D9488] text-white font-semibold"
              >
                {uploading ? "Uploading..." : "Upload File"}
              </button>
            </div>
          </form>
        </div>
      )}
    </PortalShell>
  );
}
