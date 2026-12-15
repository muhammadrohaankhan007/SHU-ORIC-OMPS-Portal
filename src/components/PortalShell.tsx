"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Briefcase,
  Target,
  CheckSquare,
  Building2,
  Handshake,
  Coins,
  Users,
  FlaskConical,
  GraduationCap,
  Gauge,
  Rocket,
  Factory,
  Cpu,
  ShieldCheck,
  TrendingUp,
  Microscope,
  Landmark,
  FileText,
  BookOpen,
  Globe,
  Calendar,
  Wallet,
  BarChart3,
  FileBarChart2,
  Library,
  Settings,
  Bell,
  Search,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  X,
  ClipboardList,
  Workflow,
  FolderLock,
} from "lucide-react";
import { useAuth } from "./AuthProvider";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  phase: 1 | 2 | 3 | 4;
}

const NAV_ITEMS: NavItem[] = [
  // Phase 1 Core Operational System (Fully Live)
  { label: "Executive Dashboard", href: "/", icon: LayoutDashboard, phase: 1 },
  { label: "My Workspace", href: "/workspace", icon: Briefcase, phase: 1 },
  { label: "Responsibility Register", href: "/responsibilities", icon: ClipboardList, phase: 1 },
  { label: "Task Management", href: "/tasks", icon: CheckSquare, phase: 1 },
  { label: "SOPs & Workflows", href: "/sops", icon: Workflow, phase: 1 },
  { label: "Documents & Evidence", href: "/documents", icon: FolderLock, phase: 1 },
  { label: "KPIs & Performance", href: "/kpis", icon: BarChart3, phase: 1 },
  { label: "Reports", href: "/reports", icon: FileBarChart2, phase: 1 },
  { label: "Notifications", href: "/notifications", icon: Bell, phase: 1 },
  { label: "Settings & Governance", href: "/settings", icon: Settings, phase: 1 },

  // Phase 2 — Research & Administration
  { label: "Strategic Planning", href: "/module/strategic-planning", icon: Target, phase: 2 },
  { label: "Partnerships & MoUs", href: "/module/mous", icon: Handshake, phase: 2 },
  { label: "Research Grants", href: "/module/research-grants", icon: Coins, phase: 2 },
  { label: "Faculty Research", href: "/module/faculty-research", icon: Users, phase: 2 },
  { label: "Research Projects", href: "/module/research-projects", icon: FlaskConical, phase: 2 },
  { label: "Administration", href: "/module/administration", icon: FileText, phase: 2 },
  { label: "Research Intelligence", href: "/module/research-intelligence", icon: BookOpen, phase: 2 },
  { label: "Knowledge Repository", href: "/module/knowledge-repository", icon: Library, phase: 2 },

  // Phase 3 — Innovation & Commercialization
  { label: "Industry Engagement", href: "/module/industry-engagement", icon: Building2, phase: 3 },
  { label: "Academic Projects", href: "/module/academic-projects", icon: GraduationCap, phase: 3 },
  { label: "ERL Assessments", href: "/module/erl-assessments", icon: Gauge, phase: 3 },
  { label: "Business Incubation", href: "/module/business-incubation", icon: Rocket, phase: 3 },
  { label: "Industry Projects", href: "/module/industry-projects", icon: Factory, phase: 3 },
  { label: "Prototypes & Pilots", href: "/module/prototypes-pilots", icon: Cpu, phase: 3 },
  { label: "Intellectual Property", href: "/module/intellectual-property", icon: ShieldCheck, phase: 3 },
  { label: "Commercialization", href: "/module/commercialization", icon: TrendingUp, phase: 3 },

  // Phase 4 — Advanced Institutional Management
  { label: "Laboratory Services", href: "/module/laboratory-services", icon: Microscope, phase: 4 },
  { label: "Investors", href: "/module/investors", icon: Landmark, phase: 4 },
  { label: "SDG Impact", href: "/module/sdg-impact", icon: Globe, phase: 4 },
  { label: "Events & Training", href: "/module/events-training", icon: Calendar, phase: 4 },
  { label: "Finance & Revenue", href: "/module/finance-revenue", icon: Wallet, phase: 4 },
];

export function PortalShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, unreadNotifications, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<
    Array<{ type: string; id: string; code: string; title: string; subtitle: string; href: string; isDemo: boolean }>
  >([]);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/v1/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          setSearchResults(data.results || []);
          setSearchOpen(true);
        }
      } catch {
        setSearchResults([]);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="h-10 w-10 mx-auto rounded-full border-4 border-[#0F2744] border-t-[#0D9488] animate-spin" />
          <p className="mt-3 text-sm text-slate-600 font-medium">Loading SHU ORIC OMPS...</p>
        </div>
      </div>
    );
  }

  if (!user) return null;

  const renderSidebarItems = (phase: 1 | 2 | 3 | 4, heading: string) => {
    const items = NAV_ITEMS.filter((i) => i.phase === phase);
    return (
      <div className="mb-3">
        {!collapsed && (
          <div className="px-3 mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {heading}
          </div>
        )}
        <div className="space-y-0.5">
          {items.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? "bg-[#0D9488] text-white shadow-sm"
                    : "text-slate-200 hover:bg-white/10 hover:text-white"
                }`}
                title={collapsed ? item.label : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && (
                  <span className="truncate flex-1">{item.label}</span>
                )}
                {!collapsed && item.phase > 1 && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
                    P{item.phase}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-[#0F2744] text-white transition-all duration-200 shrink-0 ${
          collapsed ? "w-16" : "w-64"
        }`}
      >
        <div className="h-16 flex items-center justify-between px-3 border-b border-white/10">
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-white truncate">
                SHU ORIC OMPS
              </div>
              <div className="text-[10px] text-teal-300 truncate">
                {user.institutionName}
              </div>
            </div>
          )}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-md hover:bg-white/10 text-slate-300"
            aria-label="Toggle sidebar"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-3">
          {renderSidebarItems(1, "Phase 1 — Core Operations")}
          {renderSidebarItems(2, "Phase 2 — Research & Admin")}
          {renderSidebarItems(3, "Phase 3 — Innovation & BIC")}
          {renderSidebarItems(4, "Phase 4 — Institutional")}
        </nav>

        <div className="p-3 border-t border-white/10">
          {!collapsed ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{user.fullName}</div>
                <div className="text-[10px] text-teal-300 truncate">{user.roleName}</div>
              </div>
              <button
                onClick={logout}
                className="p-1.5 rounded-md hover:bg-white/10 text-slate-300 hover:text-white"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={logout}
              className="w-full flex justify-center p-1.5 rounded-md hover:bg-white/10 text-slate-300"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-[#0F2744] text-white flex flex-col z-10">
            <div className="h-14 flex items-center justify-between px-4 border-b border-white/10">
              <span className="font-bold text-sm">SHU ORIC OMPS</span>
              <button onClick={() => setMobileOpen(false)} className="p-1">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-2 py-3">
              {renderSidebarItems(1, "Phase 1 — Core Operations")}
              {renderSidebarItems(2, "Phase 2 — Research & Admin")}
              {renderSidebarItems(3, "Phase 3 — Innovation & BIC")}
              {renderSidebarItems(4, "Phase 4 — Institutional")}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-md hover:bg-slate-100 text-slate-700"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Global Search */}
            <div className="relative w-56 sm:w-80">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => searchResults.length > 0 && setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                placeholder="Search tasks, responsibilities, SOPs, KPIs..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-100 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488] focus:bg-white"
              />
              {searchOpen && searchResults.length > 0 && (
                <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-80 overflow-y-auto z-50">
                  {searchResults.map((r) => (
                    <button
                      key={`${r.type}-${r.id}`}
                      onMouseDown={() => {
                        router.push(r.href);
                        setSearchOpen(false);
                        setSearchQuery("");
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-slate-50 border-b border-slate-100 last:border-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase text-[#0D9488]">
                          {r.type} • {r.code}
                        </span>
                        {r.isDemo && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                            DEMO
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-medium text-slate-900 truncate">{r.title}</div>
                      <div className="text-[11px] text-slate-500 truncate">{r.subtitle}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
              PKT (UTC+5) • {user.currency}
            </span>
            <Link
              href="/notifications"
              className="relative p-2 rounded-lg hover:bg-slate-100 text-slate-600"
              title="Notifications"
            >
              <Bell className="h-5 w-5" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1 right-1 h-4 min-w-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadNotifications}
                </span>
              )}
            </Link>
            <div className="hidden sm:block text-right">
              <div className="text-xs font-semibold text-slate-900">{user.fullName}</div>
              <div className="text-[11px] text-slate-500">{user.designation || user.roleName}</div>
            </div>
          </div>
        </header>

        {/* Demo Environment Transparency Banner */}
        <div className="bg-amber-50 border-b border-amber-200 px-4 lg:px-6 py-1.5 flex items-center justify-between text-[11px] text-amber-900">
          <span>
            <strong>Phase 1 Operational System:</strong> Records tagged{" "}
            <span className="px-1.5 py-0.5 rounded bg-amber-200 font-semibold">DEMO</span> are
            fictional demonstration data. Newly created records are saved as production institutional records.
          </span>
          <span className="hidden sm:inline font-medium text-amber-800">
            Role: {user.roleName}
          </span>
        </div>

        {/* Page Header & Content */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h1 className="text-xl lg:text-2xl font-bold text-[#0F2744] tracking-tight">
                {title}
              </h1>
              {subtitle && <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{subtitle}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
