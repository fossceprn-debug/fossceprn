import React, { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  UserCheck,
  Calendar,
  CalendarDays,
  FolderGit2,
  Image,
  Megaphone,
  Settings,
  ShieldCheck,
  Database,
  GraduationCap,
  LogOut,
  Menu,
  X,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  Award,
  Inbox,
  Bell,
  Sun,
  Moon,
  Pin,
  PinOff,
} from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { useTheme } from "@/lib/themeContext";
import { BrandLogo } from "@/components/common/BrandLogo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getAllEventsAdmin,
  getExecomApplications,
  getMemberApplications,
} from "@/lib/adminService";
import { extractPublicReleaseConfig } from "@/lib/publicRelease";

interface AdminLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  children,
  title,
  subtitle,
  actions,
}) => {
  const { user, role, isAdmin, isSuperAdmin, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileNavDropdownOpen, setMobileNavDropdownOpen] = useState(false);
  const [rightMenuHovered, setRightMenuHovered] = useState(false);
  const [rightMenuPinned, setRightMenuPinned] = useState(false);
  const [expandedMenuKey, setExpandedMenuKey] = useState<string | null>(null);
  const [pendingInboxCount, setPendingInboxCount] = useState(0);

  const isSidebarOpen = rightMenuHovered || rightMenuPinned;

  useEffect(() => {
    let mounted = true;
    async function loadPendingCount() {
      try {
        const [evts, exApps, memApps] = await Promise.all([
          getAllEventsAdmin("", "all").catch(() => []),
          getExecomApplications("pending").catch(() => []),
          getMemberApplications("pending").catch(() => []),
        ]);
        if (!mounted) return;
        const eventPending = evts.filter((e) => {
          const rel = extractPublicReleaseConfig(e);
          return (
            e.publication_status === "pending_approval" ||
            rel.dutyLeaveSubmittedToAdmin ||
            rel.certificatesSubmittedToAdmin
          );
        }).length;
        setPendingInboxCount(eventPending + exApps.length + memApps.length);
      } catch {
        // Ignore transient count fetch error
      }
    }
    loadPendingCount();
    return () => {
      mounted = false;
    };
  }, [location.pathname]);

  const navLinks: Array<{
    name: string;
    href: string;
    icon: any;
    badgeCount?: number;
    subItems?: Array<{ name: string; href: string }>;
  }> = [
    { name: "Overview", href: "/admin", icon: LayoutDashboard },
    {
      name: "Messages & Inbox",
      href: "/admin/messages",
      icon: Inbox,
      badgeCount: pendingInboxCount,
      subItems: [
        { name: "Approval Queue", href: "/admin/messages" },
        { name: "ExeCom Applications", href: "/admin/execom?tab=applied" },
      ],
    },
    {
      name: "Activity Calendar",
      href: "/admin/calendar",
      icon: CalendarDays,
      subItems: [
        { name: "Calendar View", href: "/admin/calendar" },
        { name: "Faculty Console", href: "/faculty/dashboard" },
      ],
    },
    { name: "Members", href: "/admin/members", icon: Users },
    {
      name: "ExeCom",
      href: "/admin/execom",
      icon: UserCheck,
      subItems: [
        { name: "Committee List", href: "/admin/execom" },
        { name: "New Member", href: "/admin/execom?action=new" },
      ],
    },
    {
      name: "Events",
      href: "/admin/events",
      icon: Calendar,
      subItems: [
        { name: "All Events", href: "/admin/events" },
        { name: "Create Event", href: "/admin/events?action=new" },
      ],
    },
    {
      name: "Certificates",
      href: "/admin/certificates",
      icon: Award,
      subItems: [
        { name: "Certificate Studio", href: "/admin/certificates" },
        { name: "Public Downloads", href: "/certificates" },
      ],
    },
    { name: "Projects", href: "/admin/projects", icon: FolderGit2 },
    { name: "Gallery", href: "/admin/gallery", icon: Image },
    { name: "Announcements", href: "/admin/announcements", icon: Megaphone },
  ];

  const systemLinks = [
    { name: "Website Settings", href: "/admin/settings", icon: Settings },
    { name: "Database & Storage", href: "/admin/storage", icon: Database },
    ...(isSuperAdmin
      ? [{ name: "Admin Users", href: "/admin/admin-users", icon: ShieldCheck, superOnly: true }]
      : []),
  ];

  const handleLogout = async () => {
    await logout();
    navigate("/admin/login");
  };

  const isActive = (path: string) => {
    if (path === "/admin") {
      return location.pathname === "/admin";
    }
    return location.pathname.startsWith(path);
  };

  const getRoleBadgeVariant = (r: string | null) => {
    switch (r) {
      case "super_admin":
        return "default";
      case "admin":
        return "default";
      case "editor":
        return "secondary";
      default:
        return "outline";
    }
  };

  return (
    <div className="h-screen h-[100dvh] bg-[#f8fafc] text-slate-800 flex flex-col lg:flex-row antialiased w-full max-w-full overflow-hidden">
      {/* MOBILE DRAWER */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 bg-white h-full flex flex-col justify-between shadow-2xl p-4 z-10 overflow-y-auto">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white font-bold text-xs flex items-center justify-center">
                    F
                  </div>
                  <span className="font-extrabold text-sm text-slate-900">FOSS CEPrn</span>
                </div>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="mt-4 space-y-1">
                {/* Highlighted Green Button for Admins & Super Admins */}
                {(isAdmin || isSuperAdmin) && (
                  <div className="mb-3">
                    <Link
                      to="/execom/dashboard"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md font-bold text-xs"
                      title="Access ExeCom Chapter Main Dashboard"
                    >
                      <div className="flex items-center gap-2">
                        <LayoutDashboard className="w-4 h-4 text-emerald-200" />
                        <span>ExeCom Main Dashboard</span>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-emerald-200" />
                    </Link>
                  </div>
                )}
                {[...navLinks, ...systemLinks].map((link) => {
                  const Icon = link.icon;
                  const active = isActive(link.href);
                  return (
                    <Link
                      key={link.name}
                      to={link.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold ${
                        active
                          ? "bg-emerald-50 text-emerald-700 font-bold"
                          : "text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{link.name}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={toggleTheme}
                className="w-full justify-center gap-2 text-xs"
              >
                {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
                <span>{isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                className="w-full justify-center gap-2 text-xs text-rose-600"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MAIN CONTENT AREA (Reserves compact 64px right rail on desktop) */}
      <div
        className={`flex-1 flex flex-col min-w-0 h-screen h-[100dvh] w-full max-w-full overflow-hidden transition-all duration-300 ${
          rightMenuPinned ? "lg:pr-72" : "lg:pr-16"
        }`}
      >
        {/* Top Navbar (Static - Pinned to top) */}
        <header className="h-16 shrink-0 bg-white border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-20 w-full max-w-full select-none">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 shrink-0"
              aria-label="Open sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>

            <Link to="/admin" className="hidden lg:flex items-center gap-2.5 shrink-0 mr-1">
              <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white font-extrabold text-sm shadow-xs">
                F
              </div>
            </Link>

            {/* Mobile Title Badge */}
            <div className="sm:hidden flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-800 truncate max-w-[140px]">{title}</span>
            </div>

            {/* Breadcrumb / Title (Tablet & Desktop) */}
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 font-medium truncate">
              <Link to="/admin" className="hover:text-emerald-600 transition-colors">
                Admin
              </Link>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="font-semibold text-slate-800 truncate">{title}</span>
            </div>
          </div>

          {/* Top Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Light / Dark Theme Toggle */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              className="h-8 w-8 rounded-lg text-slate-600 hover:text-emerald-600 hover:bg-slate-100 shrink-0"
              title={isDark ? "Switch to Light Theme" : "Switch to Dark Theme"}
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </Button>

            {/* Admin Message / Approval Panel Quick Bell */}
            <Button
              asChild
              variant="outline"
              size="sm"
              className={`h-8 text-xs font-bold gap-1.5 px-2.5 rounded-lg whitespace-nowrap ${
                pendingInboxCount > 0
                  ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                  : "border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
              title="Open Admin Message & Approval Panel"
            >
              <Link to="/admin/messages">
                <Bell className={`w-3.5 h-3.5 shrink-0 ${pendingInboxCount > 0 ? "text-amber-600" : "text-slate-500"}`} />
                <span className="hidden md:inline">Messages</span>
                {pendingInboxCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-amber-600 text-white">
                    {pendingInboxCount}
                  </span>
                )}
              </Link>
            </Button>

            {/* Highlighted Green Button for Admins & Super Admins to access ExeCom Main Dashboard */}
            {(isAdmin || isSuperAdmin) && (
              <Button
                asChild
                size="sm"
                className="h-8 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm gap-1.5 rounded-lg px-2.5 sm:px-3 whitespace-nowrap"
              >
                <Link
                  to="/execom/dashboard"
                  className="flex items-center gap-1.5"
                  title="Access ExeCom Chapter Main Dashboard"
                >
                  <LayoutDashboard className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
                  <span className="hidden sm:inline">ExeCom Dashboard</span>
                  <span className="sm:hidden text-[11px]">ExeCom</span>
                </Link>
              </Button>
            )}

            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-8 text-xs font-semibold border-slate-200 gap-1.5 px-2.5 sm:px-3 whitespace-nowrap"
            >
              <Link to="/" target="_blank" rel="noreferrer">
                <span className="hidden sm:inline">View Public Site</span>
                <span className="sm:hidden text-[11px]">Site</span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </Link>
            </Button>

            <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200 shrink-0 whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>{role?.replace("_", " ") || "Admin"}</span>
            </div>
          </div>
        </header>

        {/* Page Content Body (Scrolls independently while sidebar & top header stay static) */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden w-full">
          <main className="p-3.5 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
            {/* Header Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                  {title}
                </h1>
                {subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-1">{subtitle}</p>}
              </div>
              {actions && <div className="flex items-center gap-2.5 shrink-0">{actions}</div>}
            </div>

            {/* Children Content */}
            {children}
          </main>
        </div>

        {/* ================================================================== */}
        {/* MOBILE FLOATING ROUND MENU (Only in mobile phones, not desktop) */}
        {/* ================================================================== */}
        <div className="lg:hidden">
          {/* Backdrop overlay */}
          {mobileNavDropdownOpen && (
            <div
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-40 animate-fade-in"
              onClick={() => setMobileNavDropdownOpen(false)}
            />
          )}

          {/* Floating Dock Menu Container */}
          {mobileNavDropdownOpen && (
            <div className="fixed bottom-24 right-5 z-50 w-72 max-h-[75vh] overflow-y-auto bg-white/95 backdrop-blur-md rounded-3xl border border-slate-200/90 shadow-2xl p-3.5 space-y-2 animate-scale-in">
              <div className="px-2.5 py-1 flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                  ADMIN NAVIGATION
                </span>
                <button
                  onClick={() => setMobileNavDropdownOpen(false)}
                  className="p-1 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Main Dashboard Link */}
              {(isAdmin || isSuperAdmin) && (
                <a
                  href="https://foss.ieprn.co.in/execom/dashboard"
                  onClick={() => setMobileNavDropdownOpen(false)}
                  className="flex items-center justify-between p-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-bold transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <LayoutDashboard className="w-4 h-4 text-emerald-100" />
                    <span>ExeCom Main Dashboard</span>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-emerald-200" />
                </a>
              )}

              {/* Navigation Links */}
              <nav className="flex flex-col space-y-1">
                {[...navLinks, ...systemLinks].map((link) => {
                  const Icon = link.icon;
                  const active = isActive(link.href);
                  return (
                    <Link
                      key={link.name}
                      to={link.href}
                      onClick={() => setMobileNavDropdownOpen(false)}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                        active
                          ? "bg-emerald-50 text-emerald-700 font-bold border border-emerald-200/60"
                          : "text-slate-700 hover:bg-slate-100/80"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon className={`w-4 h-4 ${active ? "text-emerald-600" : "text-slate-400"}`} />
                        <span>{link.name}</span>
                      </div>
                      {active && <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />}
                    </Link>
                  );
                })}
              </nav>

              {/* Bottom Actions */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between px-2 text-xs">
                <Link
                  to="/"
                  target="_blank"
                  className="text-slate-500 hover:text-slate-900 font-semibold flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Public Site</span>
                </Link>

                <button
                  onClick={handleLogout}
                  className="text-rose-600 font-bold hover:text-rose-700 flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}

          {/* Circular Floating Action Button (FAB) */}
          <button
            type="button"
            onClick={() => setMobileNavDropdownOpen(!mobileNavDropdownOpen)}
            aria-label="Toggle Admin Navigation Menu"
            className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white shadow-2xl flex items-center justify-center transition-all duration-200 border-2 border-white/30 cursor-pointer focus:outline-none"
          >
            {mobileNavDropdownOpen ? (
              <X className="w-6 h-6 text-white" />
            ) : (
              <Menu className="w-6 h-6 text-white" />
            )}
          </button>
        </div>
      </div>

      {/* DESKTOP RIGHT-SIDE HOVER-COLLAPSIBLE MENU BAR */}
      <aside
        onMouseEnter={() => setRightMenuHovered(true)}
        onMouseLeave={() => setRightMenuHovered(false)}
        className={`hidden lg:flex fixed right-0 top-0 bottom-0 z-40 flex-col justify-between bg-white/95 backdrop-blur-md border-l border-slate-200/80 transition-all duration-300 ease-out select-none ${
          isSidebarOpen ? "w-72 shadow-2xl" : "w-16 shadow-sm"
        }`}
      >
        {/* Subtle proximity hover strip along the right rail edge */}
        <div
          className="absolute -left-3 top-0 bottom-0 w-3 cursor-pointer"
          aria-hidden="true"
        />

        <div className="flex flex-col h-full overflow-hidden">
          {/* Sidebar Header */}
          <div className="h-16 px-3.5 border-b border-slate-100 flex items-center justify-between shrink-0">
            {isSidebarOpen ? (
              <>
                <Link to="/admin" className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white font-bold text-sm shadow-xs shrink-0">
                    F
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-extrabold text-sm tracking-tight text-slate-900 leading-none truncate">
                      FOSS CEPrn
                    </span>
                    <span className="text-[10px] font-semibold text-emerald-600 uppercase tracking-wider mt-0.5 truncate">
                      Admin Menu
                    </span>
                  </div>
                </Link>

                <button
                  type="button"
                  onClick={() => setRightMenuPinned((prev) => !prev)}
                  className={`p-1.5 rounded-lg transition-colors shrink-0 ${
                    rightMenuPinned
                      ? "bg-emerald-50 text-emerald-700"
                      : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                  }`}
                  title={rightMenuPinned ? "Auto-collapse when mouse leaves" : "Pin menu open"}
                >
                  {rightMenuPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                </button>
              </>
            ) : (
              <div className="w-full flex items-center justify-center">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white font-extrabold text-sm shadow-xs">
                  F
                </div>
              </div>
            )}
          </div>

          {/* Scrollable Navigation Links + Sub-Items */}
          <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
            {(isAdmin || isSuperAdmin) && (
              <div>
                <Link
                  to="/execom/dashboard"
                  className={`flex items-center rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-all ${
                    isSidebarOpen ? "justify-between p-2.5 gap-2" : "justify-center p-2.5"
                  }`}
                  title="Access ExeCom Dashboard"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <LayoutDashboard className="w-4 h-4 text-emerald-100 shrink-0" />
                    {isSidebarOpen && (
                      <div className="flex flex-col text-left leading-tight min-w-0">
                        <span className="text-xs font-extrabold text-white truncate">ExeCom Dashboard</span>
                        <span className="text-[10px] text-emerald-100/90 font-semibold truncate">
                          QR &amp; Coordinators
                        </span>
                      </div>
                    )}
                  </div>
                  {isSidebarOpen && <ExternalLink className="w-3.5 h-3.5 text-emerald-200 shrink-0" />}
                </Link>
              </div>
            )}

            {/* Primary Navigation */}
            <div className="space-y-1">
              {isSidebarOpen && (
                <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Core Management
                </div>
              )}
              {navLinks.map((link) => {
                const Icon = link.icon;
                const active = isActive(link.href);
                const badgeCount = link.badgeCount || 0;
                const hasSub = Boolean(link.subItems && link.subItems.length > 0);
                const isSubExpanded = isSidebarOpen && (expandedMenuKey === link.name || active);

                return (
                  <div key={link.name} className="space-y-0.5">
                    <div className="flex items-center gap-1">
                      <Link
                        to={link.href}
                        onClick={() => hasSub && setExpandedMenuKey(link.name)}
                        title={!isSidebarOpen ? link.name : undefined}
                        className={`relative flex-1 flex items-center rounded-xl text-xs font-semibold transition-all ${
                          isSidebarOpen ? "justify-between px-3 py-2" : "justify-center py-2.5 px-2"
                        } ${
                          active
                            ? "bg-emerald-50 text-emerald-700 font-bold shadow-xs"
                            : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active ? "text-emerald-600" : "text-slate-500"
                            }`}
                          />
                          {isSidebarOpen && <span className="truncate">{link.name}</span>}
                        </div>

                        {isSidebarOpen && badgeCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white shrink-0">
                            {badgeCount}
                          </span>
                        )}
                        {!isSidebarOpen && badgeCount > 0 && (
                          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white" />
                        )}
                      </Link>

                      {isSidebarOpen && hasSub && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedMenuKey((prev) => (prev === link.name ? null : link.name))
                          }
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
                          title="Toggle sub-menu"
                        >
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform ${
                              isSubExpanded ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      )}
                    </div>

                    {/* Nested Sub-Items */}
                    {isSubExpanded && hasSub && (
                      <div className="ml-6 pl-2.5 border-l border-emerald-200/80 space-y-0.5 py-0.5">
                        {link.subItems!.map((sub) => (
                          <Link
                            key={sub.href + sub.name}
                            to={sub.href}
                            className={`block px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                              location.pathname + location.search === sub.href
                                ? "bg-emerald-100/70 text-emerald-800 font-bold"
                                : "text-slate-500 hover:text-slate-900 hover:bg-slate-50"
                            }`}
                          >
                            {sub.name}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* System Section */}
            <div className="space-y-1 pt-2 border-t border-slate-100">
              {isSidebarOpen && (
                <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Administration
                </div>
              )}
              {systemLinks.map((link) => {
                const Icon = link.icon;
                const active = isActive(link.href);
                return (
                  <Link
                    key={link.name}
                    to={link.href}
                    title={!isSidebarOpen ? link.name : undefined}
                    className={`flex items-center rounded-xl text-xs font-semibold transition-all ${
                      isSidebarOpen ? "justify-between px-3 py-2" : "justify-center py-2.5 px-2"
                    } ${
                      active
                        ? "bg-emerald-50 text-emerald-700 font-bold shadow-xs"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${active ? "text-emerald-600" : "text-slate-500"}`}
                      />
                      {isSidebarOpen && <span className="truncate">{link.name}</span>}
                    </div>
                    {isSidebarOpen && link.superOnly && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 shrink-0">
                        SUPER
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Theme Toggle & User Account Bar at Bottom */}
          <div className="p-2.5 border-t border-slate-100 bg-slate-50/60 space-y-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className={`w-full flex items-center rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors ${
                isSidebarOpen ? "justify-between px-3 py-2" : "justify-center py-2"
              }`}
              title={isDark ? "Switch to Light Theme" : "Switch to Dark Theme"}
            >
              <div className="flex items-center gap-2.5">
                {isDark ? (
                  <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                ) : (
                  <Moon className="w-4 h-4 text-slate-500 shrink-0" />
                )}
                {isSidebarOpen && <span>{isDark ? "Light Theme" : "Dark Theme"}</span>}
              </div>
              {isSidebarOpen && (
                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                  {isDark ? "Dark" : "Light"}
                </span>
              )}
            </button>

            <div className={`flex items-center ${isSidebarOpen ? "justify-between px-1" : "justify-center"}`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-emerald-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {(user?.full_name || user?.email || "A").substring(0, 1).toUpperCase()}
                </div>
                {isSidebarOpen && (
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-bold text-slate-800 truncate">
                      {user?.full_name || "Admin"}
                    </span>
                    <span className="text-[10px] text-slate-400 truncate max-w-[130px]">
                      {user?.email}
                    </span>
                  </div>
                )}
              </div>

              {isSidebarOpen && (
                <button
                  onClick={handleLogout}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                  title="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};

