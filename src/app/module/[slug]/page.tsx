"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Layers, ArrowRight } from "lucide-react";
import { PortalShell } from "@/components/PortalShell";

const MODULE_META: Record<
  string,
  { title: string; phase: string; owner: string; description: string }
> = {
  "strategic-planning": {
    title: "Strategic Planning & Initiative Management",
    phase: "Phase 2",
    owner: "Director ORIC (Mr. Azhar Rizvi)",
    description: "3-year strategic roadmap, annual operational plans, Gantt charts, budget allocation, and quarterly reviews.",
  },
  mous: {
    title: "Partnerships & MoU Lifecycle Management",
    phase: "Phase 2",
    owner: "Director ORIC / Manager Research & Administration",
    description: "End-to-end MoU lifecycle with auto-generated implementation plans, expiry reminders, and outcome tracking.",
  },
  "research-grants": {
    title: "Research Funding & Grant Management",
    phase: "Phase 2",
    owner: "Manager Research & Administration / Research Officer",
    description: "Funding opportunity database, faculty expertise matching, proposal checklists, and award vs. submission tracking.",
  },
  "faculty-research": {
    title: "Faculty Research & Expertise Database",
    phase: "Phase 2",
    owner: "Manager Research & Administration / Research Officer",
    description: "Faculty research profiles, publications, patents, ORCID links, self-update with verification, and expertise search.",
  },
  "research-projects": {
    title: "Research Project Management Repository",
    phase: "Phase 2",
    owner: "Manager Research & Administration",
    description: "Central repository for funded and institutional research projects with ethics, milestones, and budgets.",
  },
  administration: {
    title: "Administration, Correspondence & HEC Compliance",
    phase: "Phase 2",
    owner: "Manager Research & Administration",
    description: "Incoming/outgoing registers, meetings with auto action-item tasks, and configurable HEC compliance calendars.",
  },
  "research-intelligence": {
    title: "Research Intelligence Workspace",
    phase: "Phase 2",
    owner: "Research Officer (Huriam Naeem)",
    description: "Source-referenced funding intelligence, literature reviews, preliminary patent searches, and market briefs.",
  },
  "knowledge-repository": {
    title: "Institutional Knowledge Repository",
    phase: "Phase 2",
    owner: "Manager Research & Administration / Research Officer",
    description: "Searchable archive of verified research briefs, policies, templates, and institutional lessons learned.",
  },
  "industry-engagement": {
    title: "Industry Engagement & CRM",
    phase: "Phase 3",
    owner: "Director ORIC / Manager BIC",
    description: "University-industry CRM pipeline from Prospect to Outcome Review with automated meeting follow-up tasks.",
  },
  "academic-projects": {
    title: "Academic Project & FYP Management",
    phase: "Phase 3",
    owner: "Manager BIC (Dr. Rehan Butt)",
    description: "Centralized FYP/class project repository with Excel/CSV bulk import and auto-flagged incomplete submissions.",
  },
  "erl-assessments": {
    title: "Entrepreneurship Readiness Level (ERL) System",
    phase: "Phase 3",
    owner: "Manager BIC (Dr. Rehan Butt)",
    description: "9-dimension SHU ERL assessment rubrics (1–9 scale), radar charts, gap actions, and evidence-gated readiness.",
  },
  "business-incubation": {
    title: "Business Incubation Management (BIC)",
    phase: "Phase 3",
    owner: "Manager BIC (Dr. Rehan Butt)",
    description: "Complete startup incubation lifecycle from application to post-incubation monitoring and mentoring logs.",
  },
  "industry-projects": {
    title: "Industry Problem-to-Project Portal",
    phase: "Phase 3",
    owner: "Manager BIC (Dr. Rehan Butt)",
    description: "Industry problem intake matched to multidisciplinary SHU faculty and student teams.",
  },
  "prototypes-pilots": {
    title: "Prototype & Pilot Project Management",
    phase: "Phase 3",
    owner: "Manager BIC (Dr. Rehan Butt)",
    description: "Proof-of-concept tracking and hospital/industrial pilots with strict healthcare ethics & clinical validation gates.",
  },
  "intellectual-property": {
    title: "Intellectual Property Management",
    phase: "Phase 3",
    owner: "Manager Research & Admin / Manager BIC",
    description: "Confidential invention disclosures, prior art screening, ownership review, patent filing, and renewal reminders.",
  },
  commercialization: {
    title: "Technology Transfer & Commercialization",
    phase: "Phase 3",
    owner: "Manager BIC (Dr. Rehan Butt)",
    description: "Licensing, spin-offs, joint ventures, revenue-sharing approvals, and royalty tracking.",
  },
  "laboratory-services": {
    title: "Laboratory, Testing & Consultancy Services",
    phase: "Phase 4",
    owner: "Manager BIC / Lab Focal Persons",
    description: "Equipment inventory, calibration tracking, external testing quotations, reports, and invoicing.",
  },
  investors: {
    title: "Investment & Investor Relationship Management",
    phase: "Phase 4",
    owner: "Director ORIC / Manager BIC",
    description: "Investor profiles, pitch sessions, due diligence, and clear separation of interest vs. committed vs. realized funds.",
  },
  "sdg-impact": {
    title: "UN SDG Impact Management",
    phase: "Phase 4",
    owner: "Research Officer / Director ORIC",
    description: "17 UN SDG alignment mapping distinguishing expected impact from verified evidence-backed outcomes.",
  },
  "events-training": {
    title: "Events, Training & Competitions",
    phase: "Phase 4",
    owner: "Manager BIC / Manager Research & Admin",
    description: "Boot camps, business plan competitions, hackathons, and direct transfer of winning teams into incubation.",
  },
  "finance-revenue": {
    title: "Financial & Revenue Monitoring",
    phase: "Phase 4",
    owner: "Director ORIC / Manager Research & Admin",
    description: "Operational monitoring of projected, committed, invoiced, and realized revenue for Finance Dept reconciliation.",
  },
};

export default function ScheduledModulePage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug || "";
  const meta = MODULE_META[slug] || {
    title: slug.replace(/-/g, " "),
    phase: "Scheduled Phase",
    owner: "SHU ORIC",
    description: "Scheduled module in the approved OMPS phased implementation roadmap.",
  };

  return (
    <PortalShell
      title={meta.title}
      subtitle={`${meta.phase} Module • Primary Owner: ${meta.owner}`}
    >
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm max-w-2xl">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-xs font-semibold">
          <Layers className="h-3.5 w-3.5" /> Scheduled for {meta.phase} Delivery
        </div>
        <p className="text-sm text-slate-700 mt-4 leading-relaxed">{meta.description}</p>
        <p className="text-xs text-slate-500 mt-3">
          In accordance with the OMPS acceptance criteria, this module does not display placeholder
          buttons or fabricated metrics. Responsibilities, SOP workflows, tasks, documents, and KPIs
          for this domain are already operational in Phase 1.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href="/responsibilities"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F2744] text-white text-xs font-semibold"
          >
            View Linked Responsibilities <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/tasks"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            Manage Active Tasks
          </Link>
        </div>
      </div>
    </PortalShell>
  );
}
