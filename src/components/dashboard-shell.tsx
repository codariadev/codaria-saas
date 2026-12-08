"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  LayoutDashboard,
  Menu,
  Package,
  Scissors,
  Settings,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { switchTenantAction } from "@/app/(dashboard)/actions";

type NavItem = {
  label: string;
  href?: string;
  icon: React.ComponentType<{ className?: string }>;
  soon?: boolean;
};

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Agendamentos", icon: CalendarDays, soon: true },
  { label: "Clientes", href: "/dashboard/clientes", icon: Users },
  { label: "Profissionais", href: "/dashboard/profissionais", icon: Scissors },
  { label: "Serviços", href: "/dashboard/servicos", icon: ClipboardList },
  { label: "Estoque", icon: Package, soon: true },
  { label: "Financeiro", icon: Wallet, soon: true },
  { label: "Relatórios", icon: BarChart3, soon: true },
  { label: "Configurações", icon: Settings, soon: true },
];

function SidebarContent({
  tenantName,
  tenants,
  currentTenantId,
  onNavigate,
}: {
  tenantName: string | null;
  tenants: { id: string; name: string; role: string }[];
  currentTenantId: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-5 py-4">
        <p className="text-base font-semibold leading-tight">Codaria SaaS</p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {tenantName ?? "Sem estabelecimento vinculado"}
        </p>
      </div>

      {/* Seletor de filial: alterna o estabelecimento atual. */}
      <div className="border-b px-3 py-3">
        <label
          htmlFor="tenant-switcher"
          className="mb-1.5 block px-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
        >
          Estabelecimento
        </label>
        <select
          id="tenant-switcher"
          value={currentTenantId}
          onChange={(e) => switchTenantAction(e.target.value)}
          className="w-full rounded-lg border bg-background px-2.5 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {tenants.map((tenant) => (
            <option key={tenant.id} value={tenant.id}>
              {tenant.name}
              {tenant.role === "owner" ? " (dono)" : ""}
            </option>
          ))}
        </select>
        <Link
          href="/onboarding"
          onClick={onNavigate}
          className="mt-2 block rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground hover:bg-accent/60 hover:text-foreground"
        >
          + Nova filial
        </Link>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = item.href === pathname;
          const linkClass = cn(
            "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            isActive
              ? "bg-accent text-accent-foreground"
              : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
          );

          if (item.soon || !item.href) {
            return (
              <span
                key={item.label}
                title="Módulo em construção"
                className={cn(linkClass, "cursor-not-allowed opacity-60")}
              >
                <Icon className="size-4 shrink-0" />
                {item.label}
                <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Em breve
                </span>
              </span>
            );
          }

          return (
            <Link
              key={item.label}
              href={item.href}
              onClick={onNavigate}
              className={linkClass}
            >
              <Icon className="size-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t px-5 py-3">
        <p className="text-xs text-muted-foreground">Codaria SaaS v0.1.0</p>
      </div>
    </div>
  );
}

export default function DashboardShell({
  userName,
  userEmail,
  tenantName,
  tenants,
  currentTenantId,
  logoutButton,
  children,
}: {
  userName: string | null;
  userEmail: string;
  tenantName: string | null;
  tenants: { id: string; name: string; role: string }[];
  currentTenantId: string;
  logoutButton: React.ReactNode;
  children: React.ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const initials = (userName ?? userEmail).slice(0, 2).toUpperCase();

  return (
    <div className="min-h-screen">
      {/* Sidebar fixa no desktop */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r bg-sidebar md:block">
        <SidebarContent
          tenantName={tenantName}
          tenants={tenants}
          currentTenantId={currentTenantId}
        />
      </aside>

      {/* Sidebar deslizante no mobile */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="absolute inset-y-0 left-0 w-64 bg-sidebar shadow-xl">
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Fechar menu"
              className="absolute right-3 top-3 rounded-md p-1.5 text-muted-foreground hover:bg-accent"
            >
              <X className="size-5" />
            </button>
            <SidebarContent
              tenantName={tenantName}
              tenants={tenants}
              currentTenantId={currentTenantId}
              onNavigate={() => setMenuOpen(false)}
            />
          </aside>
        </div>
      )}

      <div className="md:pl-64">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur sm:px-6">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Abrir menu"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent md:hidden"
          >
            <Menu className="size-5" />
          </button>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">
              {tenantName ?? "Codaria SaaS"}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {userName ?? userEmail}
            </p>
          </div>

          <span className="hidden size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground sm:flex">
            {initials}
          </span>
          {logoutButton}
        </header>

        <main className="mx-auto w-full max-w-5xl p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
