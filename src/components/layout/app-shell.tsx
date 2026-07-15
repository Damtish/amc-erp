"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { branding } from "@/lib/branding";
import { demoAcademicYears, demoBranches } from "@/lib/demo-data";
import { FinanceShellProvider } from "@/components/layout/finance-shell-context";

type AppShellProps = {
  children: React.ReactNode;
  title: string;
};

type NavIconName =
  | "dashboard"
  | "students"
  | "fee-management"
  | "payments"
  | "payment-imports"
  | "reconciliation"
  | "approvals"
  | "reports"
  | "audit-log"
  | "settings";

type NavItem = {
  key: string;
  label: string;
  href?: string;
  icon: NavIconName;
};

const navItems: NavItem[] = [
  { key: "dashboard", label: "Dashboard", href: "/dashboard", icon: "dashboard" },
  { key: "students", label: "Students", href: "/dashboard/students", icon: "students" },
  { key: "fee-management", label: "Fee Management", icon: "fee-management" },
  { key: "payments", label: "Payments", icon: "payments" },
  { key: "payment-imports", label: "Payment Imports", href: "/dashboard/payment-imports", icon: "payment-imports" },
  { key: "reconciliation", label: "Reconciliation", icon: "reconciliation" },
  { key: "approvals", label: "Approvals", icon: "approvals" },
  { key: "reports", label: "Reports", icon: "reports" },
  { key: "audit-log", label: "Audit Log", icon: "audit-log" },
  { key: "settings", label: "Settings", icon: "settings" },
];

const pageTitleByPath: Record<string, string> = {
  "/dashboard": "Finance Dashboard",
  "/dashboard/students": "Finance Students",
  "/dashboard/payment-imports": "Payment Imports",
};

const sidebarStorageKey = "amc-erp-finance-sidebar-collapsed";

function AppIcon({ name, className }: { name: NavIconName | "menu" | "bell" | "filters" | "chevron" | "profile" | "collapse" | "expanded"; className?: string }) {
  switch (name) {
    case "dashboard":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M4 12.5 12 4l8 8.5" />
          <path d="M6.5 10.3V20h11V10.3" />
        </svg>
      );
    case "students":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M16.5 7.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z" />
          <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
        </svg>
      );
    case "fee-management":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M7 8h10" />
          <path d="M7 12h10" />
          <path d="M7 16h6" />
          <rect x="4" y="5" width="16" height="14" rx="3" />
        </svg>
      );
    case "payments":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M4 8h16v8H4z" />
          <path d="M8 12h4" />
          <path d="M16 14h.01" />
        </svg>
      );
    case "payment-imports":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M12 4v10" />
          <path d="m8 10 4 4 4-4" />
          <path d="M5 20h14" />
        </svg>
      );
    case "reconciliation":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M6 8h12" />
          <path d="M6 16h12" />
          <path d="m9 5-3 3 3 3" />
          <path d="m15 19 3-3-3-3" />
        </svg>
      );
    case "approvals":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M12 3 4 6.5V12c0 4.2 2.8 7.8 8 9 5.2-1.2 8-4.8 8-9V6.5Z" />
          <path d="m8.5 12 2.2 2.2L15.8 9.1" />
        </svg>
      );
    case "reports":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M6 4h8l4 4v12H6z" />
          <path d="M14 4v4h4" />
          <path d="M9 13h6" />
          <path d="M9 16h6" />
        </svg>
      );
    case "audit-log":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M7 4h8l2 2v14H7z" />
          <path d="M9 10h6" />
          <path d="M9 14h6" />
          <path d="M9 18h4" />
        </svg>
      );
    case "settings":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" />
          <path d="M4.5 12a7.5 7.5 0 0 1 .2-1.8l2.1-.5a5.4 5.4 0 0 1 .8-1.4l-1.1-1.9A7.5 7.5 0 0 1 9 3.9l1.6 1.4c.5-.1 1-.2 1.4-.2s.9.1 1.4.2L15 3.9a7.5 7.5 0 0 1 2.5 2.5l-1.1 1.9c.3.4.6.9.8 1.4l2.1.5c.1.6.2 1.2.2 1.8s-.1 1.2-.2 1.8l-2.1.5c-.2.5-.5 1-.8 1.4l1.1 1.9a7.5 7.5 0 0 1-2.5 2.5L14 19.7c-.5.1-1 .2-1.4.2s-.9-.1-1.4-.2L9 21.1a7.5 7.5 0 0 1-2.5-2.5l1.1-1.9c-.3-.4-.6-.9-.8-1.4l-2.1-.5c-.1-.6-.2-1.2-.2-1.8Z" />
        </svg>
      );
    case "bell":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M15 17H5c1-1 2-2.5 2-5V9a5 5 0 0 1 10 0v3c0 2.5 1 4 2 5Z" />
          <path d="M10 17a2 2 0 0 0 4 0" />
        </svg>
      );
    case "filters":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M4 6h16" />
          <path d="M7 12h10" />
          <path d="M10 18h4" />
        </svg>
      );
    case "menu":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M4 7h16" />
          <path d="M4 12h16" />
          <path d="M4 17h16" />
        </svg>
      );
    case "chevron":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      );
    case "profile":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Z" />
          <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
        </svg>
      );
    case "collapse":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M14 6 8 12l6 6" />
        </svg>
      );
    case "expanded":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="m10 6 6 6-6 6" />
        </svg>
      );
    default:
      return null;
  }
}

function SelectField({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly string[];
  className?: string;
}) {
  return (
    <label
      className={`flex min-w-0 flex-col gap-1.5 rounded-[1.15rem] border border-slate-200/80 bg-white/95 px-3.5 py-2.5 text-xs font-medium text-slate-500 shadow-sm transition hover:border-slate-300 hover:shadow-md focus-within:border-amber-300/70 focus-within:ring-2 focus-within:ring-amber-200/60 ${className ?? ""}`}
    >
      <span className="text-[0.65rem] font-semibold uppercase tracking-[0.24em] text-slate-500">
        {label}
      </span>
      <div className="relative min-w-0">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="w-full appearance-none rounded-lg bg-transparent pr-7 text-sm font-semibold text-slate-900 outline-none"
          aria-label={label}
        >
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <AppIcon
          name="chevron"
          className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        />
      </div>
    </label>
  );
}

function SidebarNavItem({
  item,
  isActive,
  isCollapsed,
  onNavigate,
}: {
  item: NavItem;
  isActive: boolean;
  isCollapsed: boolean;
  onNavigate: () => void;
}) {
  const sharedClassName = `group relative flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 ${
    isActive
      ? "bg-amber-400/15 text-amber-100 ring-1 ring-amber-300/30"
      : "text-slate-300 hover:bg-white/5 hover:text-white"
  } ${isCollapsed ? "lg:justify-center lg:px-2" : ""}`;

  const iconClassName = `h-5 w-5 shrink-0 ${isActive ? "text-amber-200" : "text-slate-300 group-hover:text-white"}`;

  const label = (
    <>
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-sm font-semibold ${
          isActive
            ? "border-amber-300/40 bg-amber-300/10 text-amber-100"
            : "border-white/10 bg-white/5 text-slate-200"
        } ${isCollapsed ? "lg:mx-auto" : ""}`}
        aria-hidden="true"
      >
        <AppIcon name={item.icon} className={iconClassName} />
      </span>
      <span className={`${isCollapsed ? "lg:hidden" : ""}`}>{item.label}</span>
      {isCollapsed ? (
        <span className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white opacity-0 shadow-2xl transition group-hover:opacity-100 group-focus-within:opacity-100">
          {item.label}
        </span>
      ) : null}
    </>
  );

  if (item.href) {
    return (
      <Link
        href={item.href}
        aria-current={isActive ? "page" : undefined}
        aria-label={item.label}
        className={sharedClassName}
        onClick={onNavigate}
      >
        {label}
      </Link>
    );
  }

  return (
    <button
      type="button"
      disabled
      aria-disabled="true"
      aria-label={`${item.label} coming soon`}
      title="Coming soon"
      className={`${sharedClassName} disabled:cursor-not-allowed disabled:opacity-75`}
    >
      {label}
    </button>
  );
}

export function AppShell({ children, title }: AppShellProps) {
  const pathname = usePathname();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [hasMounted, setHasMounted] = useState(false);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [academicYear, setAcademicYear] = useState<string>(demoAcademicYears[0]);
  const [branch, setBranch] = useState<string>(demoBranches[0]);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const savedValue = window.localStorage.getItem(sidebarStorageKey);
    const frame = window.requestAnimationFrame(() => {
      if (savedValue === "true") {
        setIsSidebarCollapsed(true);
      }

      setHasMounted(true);
    });

    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!hasMounted) {
      return;
    }

    window.localStorage.setItem(sidebarStorageKey, String(isSidebarCollapsed));
  }, [hasMounted, isSidebarCollapsed]);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setIsProfileMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsProfileMenuOpen(false);
        setIsMobileFiltersOpen(false);
        setIsSidebarOpen(false);
      }
    }

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const headerTitle = useMemo(
    () => pageTitleByPath[pathname] ?? title,
    [pathname, title],
  );

  const financeShellContextValue = useMemo(
    () => ({
      academicYear,
      branch,
      exportPermission: "finance.reports.export" as const,
      generatedBy: "AMC Staff / Finance Head",
      userRole: "Finance Head",
    }),
    [academicYear, branch],
  );

  const desktopSidebarWidthClass = isSidebarCollapsed ? "lg:pl-28" : "lg:pl-72";

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <div
        className={`fixed inset-0 z-40 bg-slate-950/60 transition-opacity lg:hidden ${
          isSidebarOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        aria-hidden="true"
        onClick={() => setIsSidebarOpen(false)}
      />

      <aside
        id="dashboard-sidebar"
        className={`fixed inset-y-0 left-0 z-50 flex h-[100dvh] min-h-screen w-72 transform flex-col overflow-x-hidden overflow-y-auto border-r border-white/10 bg-gradient-to-b from-slate-950 via-slate-950 to-slate-900 shadow-2xl ${
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        } ${hasMounted ? "transition-[transform,width] duration-200 ease-out" : "transition-none"} lg:translate-x-0 ${
          isSidebarCollapsed ? "w-72 lg:w-28" : "w-72 lg:w-72"
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-white/5 px-4 py-4">
          <div className={`flex min-w-0 items-center gap-3 ${isSidebarCollapsed ? "lg:justify-center" : ""}`}>
            <Image
              src={branding.logos.college}
              alt={branding.altText.collegeLogo}
              width={72}
              height={72}
              className="h-12 w-12 select-none object-contain lg:h-14 lg:w-14"
            />
            <div className={`min-w-0 ${isSidebarCollapsed ? "lg:hidden" : ""}`}>
              <p className="text-xs font-semibold uppercase tracking-[0.34em] text-amber-200/90">
                {branding.officialCollegeName}
              </p>
              <p className="mt-1 text-lg font-semibold tracking-wide text-white">
                {branding.systemName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsSidebarCollapsed((current) => !current)}
            className={`hidden rounded-xl border border-white/10 bg-white/5 p-2 text-slate-100 transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60 lg:inline-flex ${
              hasMounted ? "" : "transition-none"
            }`}
            aria-label={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!isSidebarCollapsed}
            title={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <AppIcon
              name={isSidebarCollapsed ? "expanded" : "collapse"}
              className="h-5 w-5"
            />
          </button>

          <button
            type="button"
            onClick={() => setIsSidebarOpen(false)}
            className={`rounded-xl border border-white/10 bg-white/5 p-2 text-slate-100 transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60 lg:hidden ${
              hasMounted ? "" : "transition-none"
            }`}
            aria-label="Close navigation"
          >
            <AppIcon name="collapse" className="h-5 w-5 rotate-180" />
          </button>
        </div>

        <nav className="flex-1 space-y-2 px-3 py-4">
          {navItems.map((item) => (
            <SidebarNavItem
              key={item.key}
              item={item}
              isActive={pathname === item.href}
              isCollapsed={isSidebarCollapsed}
              onNavigate={() => setIsSidebarOpen(false)}
            />
          ))}
        </nav>

        <div className={`border-t border-white/10 p-4 ${isSidebarCollapsed ? "lg:p-3" : ""}`}>
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-3">
            <Image
              src={branding.logos.amber}
              alt={branding.altText.amberLogo}
              width={40}
              height={40}
              className="h-9 w-9 shrink-0 select-none object-contain"
            />
            <div className={`min-w-0 ${isSidebarCollapsed ? "lg:hidden" : ""}`}>
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.28em] text-slate-400">
                Powered by AMBER.
              </p>
            </div>
          </div>
        </div>
      </aside>

      <div className={`min-h-screen min-w-0 flex-1 bg-slate-100 ${desktopSidebarWidthClass}`}>
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-gradient-to-r from-white via-slate-50 to-amber-50/40 text-slate-900 shadow-[0_1px_0_rgba(15,23,42,0.03),0_10px_28px_rgba(15,23,42,0.05)] backdrop-blur">
          <div className="h-1 bg-gradient-to-r from-amber-300 via-amber-500 to-transparent" />

          <div className="px-4 py-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <button
                  type="button"
                  onClick={() => setIsSidebarOpen(true)}
                  className="inline-flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 lg:hidden"
                  aria-controls="dashboard-sidebar"
                  aria-expanded={isSidebarOpen}
                  aria-label="Open navigation menu"
                  title="Open navigation menu"
                >
                  <AppIcon name="menu" className="h-5 w-5" />
                </button>

                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.34em] text-amber-700">
                    Finance Workspace
                  </p>
                  <h1 className="mt-2 truncate text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                    {headerTitle}
                  </h1>
                  <p className="mt-1 text-sm font-medium text-slate-600 sm:text-base">
                    {branding.officialCollegeName}
                  </p>
                </div>
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-3 lg:max-w-5xl lg:items-end">
                <div className="flex w-full flex-wrap items-center justify-end gap-2.5 rounded-[1.75rem] border border-slate-200/80 bg-white/90 p-2.5 shadow-[0_14px_40px_rgba(15,23,42,0.06)] backdrop-blur">
                  <div className="hidden md:flex md:flex-1 md:items-stretch md:gap-2 md:rounded-[1.4rem] md:border md:border-slate-200/80 md:bg-slate-50/70 md:p-1.5 md:shadow-inner lg:max-w-2xl">
                    <SelectField
                      label="Academic Year"
                      value={academicYear}
                      onChange={setAcademicYear}
                      options={demoAcademicYears}
                      className="min-w-[170px] flex-1"
                    />
                    <SelectField
                      label="Branch"
                      value={branch}
                      onChange={setBranch}
                      options={demoBranches}
                      className="min-w-[170px] flex-1"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsMobileFiltersOpen((current) => !current)}
                    className="inline-flex items-center gap-2 rounded-[1.15rem] border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 md:hidden"
                    aria-label="Toggle filters"
                    aria-expanded={isMobileFiltersOpen}
                    aria-controls="mobile-finance-filters"
                  >
                    <AppIcon name="filters" className="h-4 w-4" />
                    Filters
                  </button>

                  <button
                    type="button"
                    aria-label="Notifications"
                    className="relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                    title="Notifications"
                  >
                    <AppIcon name="bell" className="h-5 w-5" />
                    <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white" />
                  </button>

                  <div ref={profileMenuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setIsProfileMenuOpen((current) => !current)}
                      className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white px-2.5 py-2 text-left shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                      aria-label="Open profile menu"
                      aria-expanded={isProfileMenuOpen}
                      aria-haspopup="menu"
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-950 text-xs font-semibold text-white">
                        AS
                      </div>
                      <div className="hidden min-w-0 sm:block">
                        <p className="text-sm font-semibold text-slate-950">AMC Staff</p>
                        <p className="text-xs text-slate-500">Finance Head</p>
                      </div>
                      <AppIcon name="chevron" className="h-4 w-4 text-slate-500" />
                    </button>

                    {isProfileMenuOpen ? (
                      <div
                        role="menu"
                        aria-label="Profile menu"
                        className="absolute right-0 z-40 mt-3 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 text-sm shadow-2xl"
                      >
                        {["My Profile", "Account Settings", "Sign Out"].map((item) => (
                          <button
                            key={item}
                            type="button"
                            role="menuitem"
                            className="flex w-full items-center rounded-xl px-3 py-2.5 text-left text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                            onClick={() => setIsProfileMenuOpen(false)}
                          >
                            {item}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>

                <div
                  id="mobile-finance-filters"
                  className={`md:hidden ${isMobileFiltersOpen ? "block" : "hidden"} w-full`}
                >
                  <div className="grid gap-3 rounded-[1.75rem] border border-slate-200/80 bg-white/90 p-3 shadow-sm">
                    <SelectField
                      label="Academic Year"
                      value={academicYear}
                      onChange={setAcademicYear}
                      options={demoAcademicYears}
                    />
                    <SelectField
                      label="Branch"
                      value={branch}
                      onChange={setBranch}
                      options={demoBranches}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </header>

        <FinanceShellProvider value={financeShellContextValue}>
          <main className="min-h-[calc(100vh-4.5rem)] bg-slate-100 px-4 py-6 text-slate-900 sm:px-6 lg:px-8">
            {children}
          </main>
        </FinanceShellProvider>
      </div>
    </div>
  );
}
